// Ask Windows to discover a missing system root under its automatic root update policy.
// Peer certificates only enter an in-memory collection of untrusted candidates. Disable
// AIA so a peer cannot direct CryptoAPI to an arbitrary address outside browser policy.
#define WIN32_LEAN_AND_MEAN
#include <winsock2.h>
#include <ws2tcpip.h>
#include <windows.h>
#include <wincrypt.h>

int blood_windows_chain(const unsigned char *data, size_t size) {
    if (!size || size > 16384) return 0;
    HCERTSTORE extra = CertOpenStore(CERT_STORE_PROV_MEMORY, 0, 0, 0, NULL);
    if (!extra) return 0;
    PCCERT_CONTEXT leaf = NULL;
    PCCERT_CHAIN_CONTEXT chain = NULL;
    CERT_CHAIN_PARA opts = {0};
    int ok = 0;
    // A leaf followed by its issuers, each with a big-endian length prefix.
    for (unsigned count = 0; size; ++count) {
        if (size < 4 || count >= 9) goto done;
        DWORD len = ((DWORD)data[0] << 24) | ((DWORD)data[1] << 16) | ((DWORD)data[2] << 8) | data[3];
        data += 4;
        size -= 4;
        if (!len || len > size) goto done;
        if (!leaf) {
            leaf = CertCreateCertificateContext(X509_ASN_ENCODING, data, len);
            if (!leaf) goto done;
        } else if (!CertAddEncodedCertificateToStore(extra, X509_ASN_ENCODING, data, len, CERT_STORE_ADD_ALWAYS, NULL)) {
            goto done;
        }
        data += len;
        size -= len;
    }
    opts.cbSize = sizeof(opts);
    LPSTR usage = szOID_PKIX_KP_SERVER_AUTH;
    opts.RequestedUsage.dwType = USAGE_MATCH_TYPE_AND;
    opts.RequestedUsage.Usage.cUsageIdentifier = 1;
    opts.RequestedUsage.Usage.rgpszUsageIdentifier = &usage;
    if (CertGetCertificateChain(NULL, leaf, NULL, extra, &opts, CERT_CHAIN_DISABLE_AIA, NULL, &chain)) {
        ok = chain->TrustStatus.dwErrorStatus == CERT_TRUST_NO_ERROR;
        CertFreeCertificateChain(chain);
    }
done:
    if (leaf) CertFreeCertificateContext(leaf);
    CertCloseStore(extra, 0);
    return ok;
}

static HANDLE blood_job = NULL;

static void blood_job_log(const char *msg) {
    char path[512];
    DWORD n = GetEnvironmentVariableA("BLOOD_JOB_LOG", path, (DWORD)sizeof(path));
    if (n == 0 || n >= sizeof(path)) return;
    HANDLE f = CreateFileA(path, FILE_APPEND_DATA, FILE_SHARE_READ | FILE_SHARE_WRITE, NULL, OPEN_ALWAYS, FILE_ATTRIBUTE_NORMAL, NULL);
    if (f == INVALID_HANDLE_VALUE) return;
    DWORD w = 0;
    WriteFile(f, msg, (DWORD)lstrlenA(msg), &w, NULL);
    CloseHandle(f);
}

int blood_windows_job_init(void) {
    if (blood_job) return 1;
    HANDLE j = CreateJobObjectW(NULL, NULL);
    if (!j) { blood_job_log("init: CreateJobObject failed\n"); return 0; }
    JOBOBJECT_EXTENDED_LIMIT_INFORMATION info = {0};
    info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
    if (!SetInformationJobObject(j, JobObjectExtendedLimitInformation, &info, sizeof(info))) {
        blood_job_log("init: SetInformationJobObject failed\n");
        CloseHandle(j);
        return 0;
    }
    blood_job = j;
    blood_job_log("init: ok\n");
    return 1;
}

int blood_windows_job_add(unsigned int pid) {
    if (!blood_job) { blood_job_log("add: no job\n"); return 0; }
    if (!pid) { blood_job_log("add: zero pid\n"); return 0; }
    HANDLE h = OpenProcess(PROCESS_SET_QUOTA | PROCESS_TERMINATE, FALSE, pid);
    if (!h) { blood_job_log("add: OpenProcess failed\n"); return 0; }
    BOOL ok = AssignProcessToJobObject(blood_job, h);
    CloseHandle(h);
    blood_job_log(ok ? "add: ok\n" : "add: assign failed\n");
    return ok ? 1 : 0;
}

static DWORD WINAPI blood_stdio_reader(LPVOID arg) {
    SOCKET s = (SOCKET)(UINT_PTR)arg;
    HANDLE in = GetStdHandle(STD_INPUT_HANDLE);
    char buf[8192];
    DWORD got = 0;
    blood_job_log("reader: start\n");
    u_long blocking = 0;
    ioctlsocket(s, FIONBIO, &blocking);
    while (ReadFile(in, buf, (DWORD)sizeof(buf), &got, NULL) && got > 0) {
        DWORD sent = 0;
        while (sent < got) {
            int r = send(s, buf + sent, (int)(got - sent), 0);
            if (r <= 0) {
                int e = WSAGetLastError();
                if (e == WSAEWOULDBLOCK) { Sleep(5); continue; }
                if (e == WSAENOTCONN) blood_job_log("reader: not connected\n");
                else if (e == WSAENOTSOCK) blood_job_log("reader: not a socket\n");
                else if (e == WSAEINVAL) blood_job_log("reader: invalid socket\n");
                else if (e == WSAECONNRESET) blood_job_log("reader: reset\n");
                else blood_job_log("reader: send error other\n");
                shutdown(s, SD_SEND);
                return 0;
            }
            sent += (DWORD)r;
        }
        blood_job_log("reader: forwarded bytes\n");
    }
    blood_job_log("reader: eof\n");
    shutdown(s, SD_SEND);
    return 0;
}

int blood_windows_stdio_socket(void) {
    WSADATA wsa;
    if (WSAStartup(MAKEWORD(2, 2), &wsa) != 0) { blood_job_log("stdio: WSAStartup failed\n"); return 0; }
    SOCKET l = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
    if (l == INVALID_SOCKET) { blood_job_log("stdio: socket failed\n"); return 0; }
    struct sockaddr_in addr;
    ZeroMemory(&addr, sizeof(addr));
    addr.sin_family = AF_INET;
    addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    addr.sin_port = 0;
    int len = (int)sizeof(addr);
    if (bind(l, (struct sockaddr *)&addr, (int)sizeof(addr)) != 0 ||
        getsockname(l, (struct sockaddr *)&addr, &len) != 0 ||
        listen(l, 1) != 0) {
        blood_job_log("stdio: bind/name/listen failed\n");
        closesocket(l);
        return 0;
    }
    SOCKET c = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
    if (c == INVALID_SOCKET) { blood_job_log("stdio: client socket failed\n"); closesocket(l); return 0; }
    if (connect(c, (struct sockaddr *)&addr, (int)sizeof(addr)) != 0) {
        blood_job_log("stdio: connect failed\n");
        closesocket(c);
        closesocket(l);
        return 0;
    }
    SOCKET a = accept(l, NULL, NULL);
    closesocket(l);
    if (a == INVALID_SOCKET) { blood_job_log("stdio: accept failed\n"); closesocket(c); return 0; }
    HANDLE t = CreateThread(NULL, 0, blood_stdio_reader, (LPVOID)(UINT_PTR)c, 0, NULL);
    if (t == NULL) { blood_job_log("stdio: thread failed\n"); closesocket(c); closesocket(a); return 0; }
    CloseHandle(t);
    blood_job_log("stdio: ok\n");
    return (int)a;
}

long long blood_windows_fd_write(int fd, const unsigned char *data, size_t len) {
    HANDLE h = NULL;
    if (fd == 1) h = GetStdHandle(STD_OUTPUT_HANDLE);
    else if (fd == 2) h = GetStdHandle(STD_ERROR_HANDLE);
    else return -1;
    size_t done = 0;
    while (done < len) {
        DWORD w = 0;
        if (!WriteFile(h, data + done, (DWORD)(len - done), &w, NULL) || w == 0) return -1;
        done += w;
    }
    return (long long)done;
}

int blood_windows_start_stdio_reader(unsigned long long fd) {
    HANDLE t = CreateThread(NULL, 0, blood_stdio_reader, (LPVOID)(UINT_PTR)fd, 0, NULL);
    if (t == NULL) return 0;
    CloseHandle(t);
    return 1;
}

long long blood_windows_stdin_read(unsigned char *buf, size_t len) {
    HANDLE h = GetStdHandle(STD_INPUT_HANDLE);
    DWORD avail = 0;
    if (!PeekNamedPipe(h, NULL, 0, NULL, &avail, NULL)) return -1LL;
    if (avail == 0) return 0;
    if (avail > (DWORD)len) avail = (DWORD)len;
    DWORD got = 0;
    if (!ReadFile(h, buf, avail, &got, NULL)) return -1LL;
    return (long long)got;
}
