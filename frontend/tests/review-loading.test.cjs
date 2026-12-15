const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');

const flush = () => new Promise(resolve => setImmediate(resolve));
function mount(file, apiName, api, options = {}) {
  const states = [], effects = [], refs = [], callbacks = [];
  let stateIndex, effectIndex, refIndex, callbackIndex, pending = [], unmounted = false, lateWrites = 0, dirty = false;
  const hooks = { ...React,
    useState(initial) {
      const i = stateIndex++;
      if (!(i in states)) states[i] = typeof initial === 'function' ? initial() : initial;
      return [states[i], value => {
        if (unmounted) { lateWrites++; return; }
        const next = typeof value === 'function' ? value(states[i]) : value;
        if (!Object.is(states[i], next)) dirty = true;
        states[i] = next;
      }];
    },
    useRef(initial) { const i = refIndex++; return refs[i] || (refs[i] = { current: initial }); },
    useCallback(callback, dependencies) {
      const i = callbackIndex++, old = callbacks[i];
      if (!old || dependencies.some((value, j) => !Object.is(value, old.dependencies[j]))) {
        callbacks[i] = { dependencies, callback };
      }
      return callbacks[i].callback;
    },
    useEffect(callback, dependencies) {
      const i = effectIndex++, old = effects[i];
      if (!old || dependencies.some((value, j) => !Object.is(value, old.dependencies[j]))) {
        pending.push(() => { old?.cleanup?.(); effects[i] = { dependencies, cleanup: callback() }; });
      }
    },
  };
  const modules = { react: hooks, [apiName]: api,
    '../layout/Header': { Header: () => null }, './TourPreviewButton': { TourPreviewButton: () => null },
    '../../lib/api/client': { ApiError: class extends Error {} },
    ...options.modules,
  };
  const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true },
  });
  const exports = {};
  vm.runInNewContext(outputText, { exports, React: hooks, AbortController, sessionStorage: options.storage, crypto: { randomUUID: () => 'test-review-key' }, require(name) {
    assert.ok(Object.hasOwn(modules, name), `Unexpected dependency ${name}`); return modules[name];
  } });
  const Component = options.exportName ? exports[options.exportName] : exports.default || exports.StaffIdentitySetup;
  return {
    render() {
      // React commits state updates scheduled by effects before the next
      // settled observation. Preserve callback identity while doing so.
      for (let pass = 0; pass < 20; pass++) {
        dirty = false;
        stateIndex = effectIndex = refIndex = callbackIndex = 0;
        const tree = Component(options.props || { enabled: true });
        const queued = pending; pending = []; queued.forEach(effect => effect());
        if (!dirty) return tree;
      }
      throw new Error('Component effects did not settle');
    },
    unmount() { unmounted = true; effects.forEach(effect => effect.cleanup?.()); },
    lateWrites: () => lateWrites,
  };
}
function nodes(tree) {
  if (tree == null || typeof tree !== 'object') return [];
  if (Array.isArray(tree)) return tree.flatMap(nodes);
  return [tree, ...nodes(tree.props?.children)];
}
function readQueue() {
  const calls = [];
  return { calls, read(...args) { return new Promise((resolve, reject) => calls.push({ args, resolve, reject })); } };
}

test('staff identities load asynchronously and discard a response after unmount', async () => {
  const queue = readQueue();
  const page = mount('src/components/security/StaffIdentitySetup.tsx', '../../lib/api/security', { fetchStaffIdentities: queue.read });
  assert.ok(nodes(page.render()).some(node => node.props?.role === 'status'));
  assert.equal(queue.calls.length, 1);
  page.unmount();
  assert.equal(queue.calls[0].args[0].aborted, true);
  queue.calls[0].resolve({ results: [{ user_id: 'late', email: 'late@example.invalid' }] });
  await flush();
  assert.equal(page.lateWrites(), 0);
});

test('tour filter changes lock controls until the new server result and abort on unmount', async () => {
  const queue = readQueue();
  const page = mount('src/components/tours/TourReviewPage.tsx', '../../lib/api/tour-review', { reviewList: queue.read });
  let tree = page.render();
  assert.equal(nodes(tree).find(node => node.type === 'select').props.disabled, true);
  await flush();
  assert.deepEqual(queue.calls[0].args.slice(0, 2), ['pending', 1]);
  queue.calls[0].resolve({ items: [], count: 0, has_next: false });
  await flush();
  tree = page.render();
  const filter = nodes(tree).find(node => node.type === 'select');
  assert.equal(filter.props.disabled, false);
  filter.props.onChange({ target: { value: 'approved' } });
  tree = page.render();
  assert.equal(nodes(tree).find(node => node.type === 'select').props.disabled, true);
  await flush();
  assert.deepEqual(queue.calls[1].args.slice(0, 2), ['approved', 1]);
  page.unmount();
  assert.equal(queue.calls[1].args[2].aborted, true);
  queue.calls[1].reject(new Error('Cancelled response'));
  await flush();
  assert.equal(page.lateWrites(), 0);
});

test('tour unmount before its scheduled read starts makes no server request', async () => {
  const queue = readQueue();
  const page = mount('src/components/tours/TourReviewPage.tsx', '../../lib/api/tour-review', { reviewList: queue.read });
  page.render();
  page.unmount();
  await flush();
  assert.equal(queue.calls.length, 0);
  assert.equal(page.lateWrites(), 0);
});

const propertyFile = 'src/components/properties/PropertyReview.tsx';
function propertyPage(exportName, api, props, storage = new Map()) {
  return mount(propertyFile, '../../lib/api/properties', api, { exportName, props,
    storage: { getItem: key => storage.get(key) || null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) },
    modules: { '@/components/layout/Header': { Header: () => null },
      'next/navigation': { useSearchParams: () => new URLSearchParams() },
      'lucide-react': new Proxy({}, { get: () => () => null }),
      '../../lib/api/client': { apiClient: async () => ({ id: 'reviewer' }) } },
  });
}
const textOf = tree => {
  if (tree == null || typeof tree === 'boolean') return '';
  if (typeof tree !== 'object') return String(tree);
  if (Array.isArray(tree)) return tree.map(textOf).join(' ');
  return textOf(tree.props?.children);
};
const reviewDetail = { id: 'property-one', title: 'Synthetic submission', status: 'under_review', status_raw: 'under_review',
  images: [], review_revision: 2, review_version: 'observed-version', review_snapshot: {}, review_history: [],
  actions: Object.fromEntries(['approve', 'reject', 'request_revision', 'block', 'unblock'].map(key => [key, { enabled: true }])) };

test('property queue selects the first result, preserves deep links and cancels stale filter reads', async () => {
  const queue = readQueue();
  const page = propertyPage('ReviewQueueContent', { fetchAdminProperties: queue.read }, { queryId: '' });
  page.render();
  queue.calls[0].resolve({ results: [{ id: 'first', title: 'First', status: 'under_review', price: 3000 }], count: 1 });
  await flush();
  let tree = page.render();
  assert.equal(nodes(tree).find(node => node.type === 'button' && node.props['aria-pressed']).key, 'first');
  nodes(tree).find(node => node.type === 'select').props.onChange({ target: { value: 'blocked' } });
  tree = page.render();
  assert.equal(queue.calls[0].args[1].aborted, true);
  assert.equal(queue.calls[1].args[0].status, 'blocked');
  page.unmount();
  assert.equal(queue.calls[1].args[1].aborted, true);
  queue.calls[1].resolve({ results: [], count: 0 });
  await flush();
  assert.equal(page.lateWrites(), 0);

  const linkedQueue = readQueue();
  const linked = propertyPage('ReviewQueueContent', { fetchAdminProperties: linkedQueue.read }, { queryId: 'linked-id' });
  linked.render();
  linkedQueue.calls[0].resolve({ results: [], count: 0 });
  await flush();
  assert.ok(nodes(linked.render()).some(node => node.props?.id === 'linked-id'));
});

test('property queue failure offers retry instead of a false empty result', async () => {
  const queue = readQueue();
  const page = propertyPage('ReviewQueueContent', { fetchAdminProperties: queue.read }, { queryId: '' });
  page.render();
  queue.calls[0].reject(new Error('Synthetic queue failure'));
  await flush();
  const tree = page.render();
  assert.equal(textOf(tree).includes('لا توجد طلبات بهذه الحالة'), false);
  nodes(tree).find(node => node.type === 'button' && textOf(node).includes('إعادة المحاولة')).props.onClick();
  page.render();
  assert.equal(queue.calls.length, 2);
});

test('failed property detail stops loading and retries successfully', async () => {
  const detail = readQueue();
  const page = propertyPage('ReviewDetail', { fetchAdminPropertyDetail: detail.read }, { id: 'property-one', onChanged() {} });
  page.render(); await flush();
  detail.calls[0].reject(new Error('Synthetic detail failure'));
  await flush();
  let tree = page.render();
  assert.equal(tree.props['aria-busy'], false);
  assert.ok(textOf(tree).includes('تعذّر تحميل الطلب'));
  nodes(tree).find(node => node.type === 'button').props.onClick();
  page.render();
  detail.calls[1].resolve(reviewDetail);
  await flush();
  tree = page.render();
  assert.ok(nodes(tree).some(node => node.type === 'form'));
  assert.equal(nodes(tree).find(node => node.type === 'fieldset').props.disabled, false);
});

test('property refresh locks decisions and failed refresh keeps the old version read-only', async () => {
  const detail = readQueue();
  let writes = 0;
  const page = propertyPage('ReviewDetail', { fetchAdminPropertyDetail: detail.read, moderateProperty: async () => { writes++; } }, { id: 'property-one', onChanged() {} });
  page.render(); await flush(); detail.calls[0].resolve(reviewDetail); await flush();
  let tree = page.render();
  nodes(tree).find(node => node.type === 'button' && textOf(node) === ' تحديث').props.onClick();
  tree = page.render();
  assert.equal(nodes(tree).find(node => node.type === 'fieldset').props.disabled, true);
  detail.calls[1].reject(new Error('Synthetic refresh failure')); await flush();
  tree = page.render();
  assert.equal(nodes(tree).find(node => node.type === 'fieldset').props.disabled, true);
  nodes(tree).find(node => node.type === 'form').props.onSubmit({ preventDefault() {} }); await flush();
  assert.equal(writes, 0);
});

test('an uncertain property decision retains the original key and blocks another command', async () => {
  const detail = readQueue(), calls = [], storage = new Map();
  const page = propertyPage('ReviewDetail', { fetchAdminPropertyDetail: detail.read,
    moderateProperty: async (...args) => { calls.push(args); throw new Error('Synthetic lost response'); },
  }, { id: 'property-one', onChanged() {} }, storage);
  page.render(); await flush(); detail.calls[0].resolve(reviewDetail); await flush();
  let tree = page.render();
  nodes(tree).find(node => node.type === 'form').props.onSubmit({ preventDefault() {} }); await flush();
  assert.equal(calls.length, 1);
  assert.equal(calls[0][2].expected_version, 'observed-version');
  assert.equal(storage.get('property-review:reviewer:property-one'), 'test-review-key');
  tree = page.render();
  assert.equal(nodes(tree).find(node => node.type === 'fieldset').props.disabled, true);
  nodes(tree).find(node => node.type === 'form').props.onSubmit({ preventDefault() {} }); await flush();
  assert.equal(calls.length, 1);
  assert.ok(textOf(page.render()).includes('استعادة نتيجة القرار'));
});
