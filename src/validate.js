// The planner's output is untrusted. Only these actions can ever run.
const ACTIONS = {
  goto: ['path'],
  fill: ['label', 'value'],
  select: ['label', 'value'],
  click: ['role', 'name'],
  expectText: ['text'],
  expectPath: ['path'],
  expectSubmitted: [],
  expectNotSubmitted: [],
};

function stepProblem(step, site, allowForms) {
  if (!step || typeof step !== 'object') return 'a step is not an object';
  if (!Object.hasOwn(ACTIONS, step.action)) return `unknown action "${step.action}"`;
  const fields = ACTIONS[step.action];
  for (const f of fields)
    if (typeof step[f] !== 'string' || !step[f] || step[f].length > 500) return `${step.action} needs a valid "${f}"`;
  const extra = Object.keys(step).filter((k) => k !== 'action' && !fields.includes(k));
  if (extra.length) return `${step.action} has unexpected "${extra[0]}"`;

  if ('path' in step) {
    const url = step.path.startsWith('/') ? URL.parse(step.path, site.origin) : null;
    if (url?.origin !== site.origin) return `"${step.path}" is not a path on this site`;
  }
  if (step.action === 'goto' && !site.pages.some((p) => p.path === step.path)) return `page "${step.path}" was not found on the site`;
  const forms = site.pages.flatMap((p) => p.forms);
  if ('label' in step && !forms.some((f) => f.fields.some((x) => x.label === step.label))) return `no field labelled "${step.label}"`;
  if (step.action === 'click') {
    if (!['button', 'link'].includes(step.role)) return `cannot click role "${step.role}"`;
    if (step.role === 'button' && !allowForms) return 'form submission is not allowed on this site';
    const names = step.role === 'link' ? site.pages.flatMap((p) => p.links.map((l) => l.text)) : forms.flatMap((f) => f.buttons);
    if (!names.includes(step.name)) return `no ${step.role} named "${step.name}"`;
  }
  return null;
}

export function validatePlan(plan, site, { allowForms = false, maxTests = 40 } = {}) {
  if (!Array.isArray(plan?.tests)) throw new Error('The planner did not return a list of tests.');
  const accepted = [], rejected = [];
  for (const test of plan.tests) {
    const name = typeof test?.name === 'string' && test.name ? test.name.slice(0, 150) : 'Unnamed test';
    const steps = Array.isArray(test?.steps) ? test.steps : [];
    let reason = null;
    if (accepted.length >= maxTests) reason = `over the limit of ${maxTests} tests`;
    else if (!steps.length || steps.length > 25) reason = 'needs 1 to 25 steps';
    else if (steps[0]?.action !== 'goto') reason = 'must start by opening a page';
    else reason = steps.map((s) => stepProblem(s, site, allowForms)).find(Boolean) ?? null;
    if (!reason && !steps.some((s, i) => s.action.startsWith('expect') || (s.action === 'goto' && i === steps.length - 1))) reason = 'does not check anything';
    if (reason) rejected.push({ name, reason });
    else accepted.push({ name, why: typeof test.why === 'string' ? test.why.slice(0, 300) : '', steps });
  }
  return { accepted, rejected };
}
