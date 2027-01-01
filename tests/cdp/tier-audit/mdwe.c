// mdwe CMD...: run CMD where no mapping may gain the right to execute (systemd's MemoryDenyWriteExecute).
#include <stdio.h>
#include <sys/prctl.h>
#include <unistd.h>
#ifndef PR_SET_MDWE
#define PR_SET_MDWE 65
#endif
int main(int c, char **v) { if (prctl(PR_SET_MDWE, 1, 0, 0, 0)) { perror("PR_SET_MDWE"); return 99; } execvp(v[1], v + 1); perror("exec"); return 98; }
