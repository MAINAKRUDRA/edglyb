// LD_PRELOAD: mprotect to executable, mmap or munmap fail from the Nth call of a kind on (FAIL=exec:3, rw:2, map:1, count M for how many).
#define _GNU_SOURCE
#include <dlfcn.h>
#include <errno.h>
#include <stdlib.h>
#include <string.h>
#include <sys/mman.h>
#include <stdio.h>
static int n_exec, n_rw, n_map, hits;
static int due(const char *k, int *n) { const char *f = getenv("FAIL"); if (!f) return 0; size_t l = strlen(k); if (strncmp(f, k, l) || f[l] != ':') return 0; int from = atoi(f + l + 1), many = 1; const char *x = strchr(f + l, 'x'); if (x) many = atoi(x + 1); ++*n; if (*n >= from && *n < from + many) { hits++; const char *g = getenv("FAIL_LOG"); if (g) { FILE *o = fopen(g, "a"); if (o) { fprintf(o, "%s %d\n", k, *n); fclose(o); } } return 1; } return 0; }
int mprotect(void *p, size_t n, int prot) { static int (*r)(void *, size_t, int); if (!r) r = dlsym(RTLD_NEXT, "mprotect"); if ((prot & PROT_EXEC) ? due("exec", &n_exec) : (prot == 3 && n == 4096 && due("rw", &n_rw))) { errno = EACCES; return -1; } return r(p, n, prot); }
void *mmap(void *a, size_t n, int prot, int fl, int fd, off_t o) { static void *(*r)(void *, size_t, int, int, int, off_t); if (!r) r = dlsym(RTLD_NEXT, "mmap"); if (n == 1048576 && prot == 3 && fl == 34 && a == 0 && due("map", &n_map)) { errno = ENOMEM; return MAP_FAILED; } return r(a, n, prot, fl, fd, o); }
__attribute__((destructor)) static void end(void) { if (getenv("FAIL")) fprintf(stderr, "[failed on purpose: %d]\n", hits); }
