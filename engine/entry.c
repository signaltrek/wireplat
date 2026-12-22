/* Wireplat: browser entry point for nec2c. GPL-3.0-or-later.
 * nec2c's own main() is renamed at compile time (-Dmain=nec_main) and called
 * here with fixed virtual file names. */
#include <emscripten.h>
int nec_main(int argc, char **argv);
EMSCRIPTEN_KEEPALIVE int nec_run(void) {
  static char a0[] = "nec2c", a1[] = "-i", a2[] = "/in.nec", a3[] = "-o", a4[] = "/out.txt";
  char *argv[] = {a0, a1, a2, a3, a4, 0};
  return nec_main(5, argv);
}
