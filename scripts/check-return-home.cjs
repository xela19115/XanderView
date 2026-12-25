const fs = require('fs');
const vm = require('vm');
const assert = require('assert');
for (const view of ['app', 'app/xanderview']) {
  let time = 10000, foreground = 'com.samsung.tv.csfs', calls = 0, callback, visible;
  const storage = {};
  let worker, timer;

  const document = { hidden: true, addEventListener: (_, fn) => { visible = fn; } };
  const context = {
    navigator: {userAgent: 'Mozilla/5.0 (SMART-TV; Linux; Tizen 6.5)' },
    document, Date: { now: () => time }, localStorage: { getItem: k => storage[k] || null, setItem: (k, v) => { storage[k] = v; } },
    setInterval: fn => { timer = fn; return 1; },
    Worker: function () { worker = this; this.terminate = () => {}; Object.defineProperty(this, 'onmessage', { set: fn => { callback = fn; } }); },
    tizen: { application: { launch: id => { assert.equal(id, 'XanderView.XanderView'); calls++; } } },
    webapis: { appcommon: { getForegroundAppId: () => foreground } }, location: { protocol: 'http:' }
  };
  context.window = context;
  vm.runInNewContext(fs.readFileSync(view + '/return-home.js', 'utf8'), context);
  const control = context.XanderViewReturnHome;
  assert.equal(control.enabled(), true);
  callback(); time += 801; callback(); assert.equal(calls, 1, 'Samsung Home causes one return');
  callback(); time += 1000; callback(); assert.equal(calls, 1, 'return is rate limited');
  foreground = 'org.tizen.netflix-app'; time += 5000; callback(); time += 1000; callback(); assert.equal(calls, 1, 'streaming apps remain foreground');
  foreground = 'com.samsung.tv.csfs'; control.pause(30000); time += 5000; callback(); assert.equal(calls, 1, 'intentional Samsung screens are paused');
  document.hidden = false; visible(); callback(); document.hidden = true; callback(); time += 801; callback(); assert.equal(calls, 2, 'return resumes after launcher is visible again');
  control.setEnabled(false); time += 10000; callback(); assert.equal(calls, 2, 'disabled option prevents return');
  vm.runInNewContext(fs.readFileSync(view + '/return-home.js', 'utf8'), context);
  assert.equal(context.XanderViewReturnHome.enabled(), false, 'remember opt-out');
  context.XanderViewReturnHome.setEnabled(true);
  worker.onerror();
  timer(); time += 1000; timer();
  assert.equal(calls, 3, 'timer takes over if worker fails');
  const scripts = [];
  let retry;
  context.location.protocol = 'file:';
  context.webapis = {};
  context.setTimeout = fn => { retry = fn; };
  document.createElement = () => ({});
  document.head = { appendChild: el => scripts.push(el.src) };
  vm.runInNewContext(fs.readFileSync(view + '/return-home.js', 'utf8'), context);
  assert.deepEqual(scripts, ['$WEBAPIS/webapis/webapis.js'], 'partial webapis needs AppCommon');
  context.webapis.appcommon = { getForegroundAppId: () => foreground };
  retry();
  assert.equal(scripts.length, 1, 'do not reload a working library');
  callback(); time += 1000; callback();
  assert.equal(calls, 4, 'Home detected after delayed AppCommon load');
  context.webapis = {};
  vm.runInNewContext(fs.readFileSync(view + '/return-home.js', 'utf8'), context);
  retry();
  assert.equal(scripts.length, 3, 'retry once if the module is still missing');
  console.log(view + ' Home return passed');
}
