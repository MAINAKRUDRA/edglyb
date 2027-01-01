// C8: a derived constructor returns a primitive. The TypeError is thrown at the return; compiled code says where it
// left the last time before, here at super().
let m = []; class K extends Object { constructor() { super(); 0; return 0; } }
for (let i = 0; i < 4; i++) try { new K; } catch (e) { m.push(/eval[^ ]*:(\d+:\d+)|(\d+:\d+)/.exec(e.stack)[0].split(":").slice(-2).join(":")); }
m.join();
