// What the tier keeps for one process: its settings, the number of the current
// generation of code, and where the arena's chunks are. State of the process and
// not of a layer, because a layer's state travels as a hidden argument through
// every function that can reach the interpreter, with the tier off as well.
#include <stdatomic.h>
#include <stddef.h>
#include <stdint.h>
#include <string.h>

enum { SETTINGS = 9, ARENA_WORDS = 34 };

// Written once by the root, before a page exists. Zero, which is off, until then.
static uint64_t settings[SETTINGS];
static _Atomic uint64_t generation = 1;

void bb_process_begin(const uint64_t *words, size_t n) {
    memcpy(settings, words, (n < SETTINGS ? n : SETTINGS) * sizeof *words);
}
uint64_t bb_process_setting(uint32_t i) { return i < SETTINGS ? settings[i] : 0; }
// jsjit.Tuning, in the order of its fields.
struct tuning { uint64_t heat, exit_cost, saves, window, trials; _Bool poison; uint64_t cooldown; };
struct tuning bb_process_tuning(void) {
    return (struct tuning){settings[2], settings[3], settings[4], settings[5], settings[6], settings[7] != 0, settings[8]};
}

uint64_t bb_process_generation(void) { return atomic_load_explicit(&generation, memory_order_relaxed); }
void bb_process_renew(void) { atomic_fetch_add_explicit(&generation, 1, memory_order_relaxed); }

// The arena is taken out, changed and put back. Whoever comes meanwhile waits:
// that is for safety only, one thread of a process runs JavaScript.
static uint64_t arena[ARENA_WORDS];
static atomic_flag taken = ATOMIC_FLAG_INIT;
void bb_process_take(uint64_t *out, size_t n) {
    while (atomic_flag_test_and_set_explicit(&taken, memory_order_acquire)) {}
    memcpy(out, arena, (n < ARENA_WORDS ? n : ARENA_WORDS) * sizeof *out);
}
void bb_process_put(const uint64_t *words, size_t n) {
    memcpy(arena, words, (n < ARENA_WORDS ? n : ARENA_WORDS) * sizeof *words);
    atomic_flag_clear_explicit(&taken, memory_order_release);
}
