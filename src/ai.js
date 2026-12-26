// Works with any service offering an OpenAI-compatible chat completions endpoint.
export function aiConfig(env = process.env) {
  const { GOODCHECK_AI_URL: url, GOODCHECK_AI_KEY: key, GOODCHECK_AI_MODEL: model } = env;
  if (!url && !key && !model) return null;
  if (!url || !key || !model) throw new Error('Set all three: GOODCHECK_AI_URL, GOODCHECK_AI_KEY and GOODCHECK_AI_MODEL.');
  return { url: url.replace(/\/$/, ''), key, model };
}

export async function askJson(config, system, data) {
  const response = await fetch(`${config.url}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${config.key}` },
    body: JSON.stringify({
      model: config.model,
      response_format: { type: 'json_object' },
      messages: [{ role: 'system', content: system }, { role: 'user', content: JSON.stringify(data) }],
    }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok) throw new Error(`The AI service returned ${response.status}: ${(await response.text()).slice(0, 300)}`);
  const content = (await response.json()).choices?.[0]?.message?.content;
  try {
    return JSON.parse(content);
  } catch {
    throw new Error('The AI service did not return valid JSON.');
  }
}
