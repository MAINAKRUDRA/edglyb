// Where the program's `bb_leaf` is, for compiled code to call: see `math_leaf` in js/math.blood. 0 in a program without one.
#include <stdint.h>

#if defined(__linux__)
extern double bb_leaf(uint32_t, double, double) __attribute__((weak));
uint64_t bb_leaf_address(void) { return (uint64_t)bb_leaf; }
#else
uint64_t bb_leaf_address(void) { return 0; }
#endif
