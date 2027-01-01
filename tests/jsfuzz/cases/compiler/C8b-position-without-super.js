// C8b: a derived constructor that never calls super(). The ReferenceError is thrown at the end; compiled code says where it
// left the last time before.
let m = []; function mix() { return 1; } class K extends Object { constructor() { mix(); } }
for (let i = 0; i < 4; i++) try { new K; } catch (e) { m.push(e.name + " " + /(\d+:\d+)\)?$/m.exec(e.stack)[1]); }
m.join();
