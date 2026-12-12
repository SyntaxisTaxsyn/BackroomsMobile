const storageKey = 'fluorescent-depths.autoplay.v1';
const steps = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const counters = ['exits', 'captures', 'timeouts', 'deepest', 'decisions'];

export function createAutoplay(storage, random = Math.random) {
  const stats = Object.fromEntries(counters.map(key => [key, 0]));
  const values = Object.create(null);
  let persistent = Boolean(storage);
  try {
    const saved = JSON.parse(storage?.getItem(storageKey) ?? 'null');
    for (const key of counters) {
      const value = saved?.stats?.[key];
      if (Number.isSafeInteger(value) && value >= 0) stats[key] = value;
    }
    for (const [key, value] of Object.entries(saved?.values ?? {})) {
      if (/^[01]{7}$/.test(key) && Number.isFinite(value)) values[key] = value;
    }
  } catch {
    // Corrupt or unavailable storage does not prevent a training session.
  }

  let visits = new Map();
  let pending;
  let dirty = false;

  function save() {
    if (!dirty || !persistent) return;
    try {
      storage.setItem(storageKey, JSON.stringify({ stats, values }));
      dirty = false;
    } catch {
      persistent = false;
    }
  }

  function resetLevel() {
    visits = new Map();
    pending = undefined;
  }

  function learn(reward, next = 0) {
    if (!pending) return;
    const old = values[pending.key] ?? 0;
    values[pending.key] = old + .2 * (reward + .82 * next - old);
    dirty = true;
  }

  function choose(grid, [x, z], exit, danger, water) {
    const here = z * grid.length + x;
    visits.set(here, (visits.get(here) ?? 0) + 1);
    const choices = [];
    for (const [dx, dz] of steps) {
      const nx = x + dx;
      const nz = z + dz;
      if (grid[nz]?.[nx] !== 0) continue;
      const progress = exit[z][x] - exit[nz][nx];
      const distance = danger?.[nz][nx] ?? Infinity;
      const towardHunter = distance < (danger?.[z][x] ?? Infinity);
      const wet = Boolean(water?.[nz][nx]);
      const repeat = visits.get(nz * grid.length + nx) ?? 0;
      const deadEnd = steps.filter(([i, j]) => grid[nz + j]?.[nx + i] === 0).length === 1 && exit[nz][nx] !== 0;
      const key = [progress > 0, distance <= 2, distance <= 5, towardHunter, wet, repeat > 0, deadEnd]
        .map(Number).join('');
      const risk = distance <= 1 ? 6 : distance <= 3 && towardHunter ? 2 : 0;
      const prior = progress * 1.7 - risk - Math.min(repeat, 6) * .35 - Number(wet) * .25 - Number(deadEnd);
      choices.push({ cell: [nx, nz], key, prior, reward: progress * .65 - .22 - risk * .45 - Number(wet) * .1 });
    }
    if (!choices.length) return [x, z];
    const nextValue = Math.max(...choices.map(choice => values[choice.key] ?? 0));
    learn(pending?.reward ?? 0, nextValue);

    let best = choices[0];
    let bestScore = -Infinity;
    for (const choice of choices) {
      const score = choice.prior + .35 * (values[choice.key] ?? 0);
      if (score > bestScore) {
        best = choice;
        bestScore = score;
      }
    }
    const exploration = .025 + .115 / (1 + stats.decisions / 450);
    pending = random() < exploration ? choices[Math.floor(random() * choices.length)] : best;
    stats.decisions++;
    dirty = true;
    if (stats.decisions % 20 === 0) save();
    return pending.cell;
  }

  function finish(outcome, depth) {
    learn(outcome === 'exits' ? 15 : outcome === 'captures' ? -20 : -10);
    stats[outcome]++;
    stats.deepest = Math.max(stats.deepest, depth);
    dirty = true;
    resetLevel();
    save();
  }

  return { stats, choose, finish, resetLevel, save, get persistent() { return persistent; } };
}
