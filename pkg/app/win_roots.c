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

int blood_windows_job_init(void) {
    if (blood_job) return 1;
    HANDLE j = CreateJobObjectW(NULL, NULL);
    if (!j) return 0;
    JOBOBJECT_EXTENDED_LIMIT_INFORMATION info = {0};
    info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
    if (!SetInformationJobObject(j, JobObjectExtendedLimitInformation, &info, sizeof(info))) {
        CloseHandle(j);
        return 0;
    }
    blood_job = j;
    return 1;
}

int blood_windows_job_add(unsigned int pid) {
    if (!blood_job || !pid) return 0;
    HANDLE h = OpenProcess(PROCESS_SET_QUOTA | PROCESS_TERMINATE, FALSE, pid);
    if (!h) return 0;
    BOOL ok = AssignProcessToJobObject(blood_job, h);
    CloseHandle(h);
    return ok ? 1 : 0;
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
