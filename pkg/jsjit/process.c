/* One arena per process. Keep the opaque words out of the service layer:
 * layer state would travel through the interpreter even with compilation off.
 * The lock covers entry as well as mutation, not just the snapshot copy.
 * Contention is a refusal; never wait for a thread running generated code.
 */
#include <stdatomic.h>
#include <stddef.h>
#include <stdint.h>
#include <string.h>

// Same probe and root setting as before. Off until explicitly allowed.
extern int32_t bb_kernel_permitted(void);
static _Atomic int32_t allowed;
void bb_generated_allow(int32_t on) { allowed = on != 0 && bb_kernel_permitted(); }
int32_t bb_generated_allowed(void) { return allowed; }

enum { WORDS = 35 }; /* generation, used, count, 32 chunk bases */
static uint64_t arena[WORDS] = {1};
static atomic_flag taken = ATOMIC_FLAG_INIT;

int32_t bb_process_take(uint64_t *out, size_t n) {
    if (n != WORDS || atomic_flag_test_and_set_explicit(&taken, memory_order_acquire)) return 0;
    memcpy(out, arena, sizeof arena);
    return 1;
}

void bb_process_put(const uint64_t *in, size_t n) {
    if (n == WORDS) memcpy(arena, in, sizeof arena);
    atomic_flag_clear_explicit(&taken, memory_order_release);
}

// Keep platform-specific flags and unsupported-host stubs at the ABI
// boundary. The root still uses the existing kernel's permission probe.
#if defined(__linux__) && defined(__x86_64__) && !defined(__ILP32__) && !defined(BB_NO_JIT)
#include <sys/mman.h>
#include <unistd.h>

uint64_t bb_code_map(uint64_t size) {
    if (sysconf(_SC_PAGESIZE) != 4096) return UINT64_MAX;
    return (uintptr_t)mmap(NULL, size, PROT_NONE, MAP_PRIVATE | MAP_ANONYMOUS, -1, 0);
}

int32_t bb_code_writable(uint64_t at, uint64_t size) {
    // Don't request READ here: READ_IMPLIES_EXEC can add execute permission.
    return mprotect((void *)(uintptr_t)at, size, PROT_WRITE) == 0;
}

void bb_code_copy(uint64_t at, const uint8_t *bytes, size_t size) {
    memcpy((void *)(uintptr_t)at, bytes, size);
}

int32_t bb_code_executable(uint64_t at, uint64_t size) {
    return mprotect((void *)(uintptr_t)at, size, PROT_READ | PROT_EXEC) == 0;
}

int32_t bb_code_release(uint64_t at, uint64_t size) {
    void *p = (void *)(uintptr_t)at;
    if (munmap(p, size) == 0) return 1;
    // The generation is dead. Revoke access if possible; in either case
    // retain the mapping for retry and prohibit entry and publication.
    (void)mprotect(p, size, PROT_NONE);
    return 0;
}
#else
uint64_t bb_code_map(uint64_t size) { return UINT64_MAX; }
int32_t bb_code_writable(uint64_t at, uint64_t size) { return 0; }
void bb_code_copy(uint64_t at, const uint8_t *bytes, size_t size) {}
int32_t bb_code_executable(uint64_t at, uint64_t size) { return 0; }
int32_t bb_code_release(uint64_t at, uint64_t size) { return 0; }
#endif
