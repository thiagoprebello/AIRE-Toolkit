volatile int fixture_result = 0;
__declspec(noinline) int fixture_add(int a, int b) { return a + b; }
void mainCRTStartup(void) { fixture_result = fixture_add(2, 3); }
