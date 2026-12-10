export const SIZE = 17;
export const CELL = 3.25;
const steps = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export const start = [1, 1];
export const center = cell => (cell + 0.5) * CELL;
export const gridCell = position => Math.floor(position / CELL);
export const isOpen = (grid, x, z) => grid[z]?.[x] === 0;

export function flood(grid, origin) {
  const distances = Array.from({ length: SIZE }, () => Array(SIZE).fill(-1));
  const queue = [origin];
  distances[origin[1]][origin[0]] = 0;
  for (let i = 0; i < queue.length; i++) {
    const [x, z] = queue[i];
    for (const [dx, dz] of steps) {
      const nx = x + dx;
      const nz = z + dz;
      if (!isOpen(grid, nx, nz) || distances[nz][nx] !== -1) continue;
      distances[nz][nx] = distances[z][x] + 1;
      queue.push([nx, nz]);
    }
  }
  return { distances, queue };
}

export function generateMaze() {
  const grid = Array.from({ length: SIZE }, () => Array(SIZE).fill(1));
  const stack = [start];
  grid[1][1] = 0;
  while (stack.length) {
    const [x, z] = stack.at(-1);
    const choices = steps.filter(([dx, dz]) => {
      const nx = x + dx * 2;
      const nz = z + dz * 2;
      return nx > 0 && nz > 0 && nx < SIZE - 1 && nz < SIZE - 1 && grid[nz][nx] === 1;
    });
    if (!choices.length) {
      stack.pop();
      continue;
    }
    const [dx, dz] = choices[Math.floor(Math.random() * choices.length)];
    grid[z + dz][x + dx] = 0;
    grid[z + 2 * dz][x + 2 * dx] = 0;
    stack.push([x + 2 * dx, z + 2 * dz]);
  }
  for (let z = 1; z < SIZE - 1; z++) {
    for (let x = 1; x < SIZE - 1; x++) {
      if ((x + z) % 2 === 1 && Math.random() < 0.13) grid[z][x] = 0;
    }
  }
  for (let z = 1; z <= 3; z++) {
    for (let x = 1; x <= 3; x++) grid[z][x] = 0;
  }
  grid[3][4] = grid[4][3] = 0;
  const { distances, queue } = flood(grid, start);
  const exit = queue.at(-1);
  const fromExit = flood(grid, exit).distances;
  const exitDistance = distances[exit[1]][exit[0]];
  const offRoute = queue.filter(([x, z]) => {
    const distance = distances[z][x];
    return distance + fromExit[z][x] > exitDistance;
  });
  const spawnCells = offRoute.filter(([x, z]) => distances[z][x] >= 12);
  const hunter = spawnCells.length
    ? spawnCells[Math.floor(Math.random() * spawnCells.length)]
    : offRoute.at(-1);
  return { grid, exit, hunter };
}

export function generatePoolrooms() {
  const grid = Array.from({ length: SIZE }, (_, z) =>
    Array.from({ length: SIZE }, (_, x) => Number(x === 0 || z === 0 || x === SIZE - 1 || z === SIZE - 1)));
  const pools = [];
  const water = Array.from({ length: SIZE }, () => Array(SIZE).fill(false));
  const divider = 6 + Math.floor(Math.random() * 4);
  for (const [left, right] of [[2, divider - 1], [divider + 1, 14]]) {
    const bridge = 5 + Math.floor(Math.random() * 5);
    for (const [front, back] of [[2, bridge - 1], [bridge + 1, 13]]) {
      pools.push({ left, right, front, back });
      for (let z = front; z <= back; z++) {
        for (let x = left; x <= right; x++) water[z][x] = true;
      }
      grid[bridge][left] = grid[bridge][right] = 1;
    }
  }
  for (const z of [3, 7, 11]) grid[z][divider] = 1;
  return {
    grid, pools, water,
    spawn: [8, 15],
    exit: [Math.random() < .5 ? 1 : 15, 1],
  };
}

export function nextCell(grid, distances, x, z) {
  const distance = distances[z][x];
  for (const [dx, dz] of steps) {
    if (isOpen(grid, x + dx, z + dz) && distances[z + dz][x + dx] === distance - 1) {
      return [x + dx, z + dz];
    }
  }
  return [x, z];
}

export function canOccupy(grid, x, z, radius) {
  for (const dx of [-radius, radius]) {
    for (const dz of [-radius, radius]) {
      if (!isOpen(grid, gridCell(x + dx), gridCell(z + dz))) return false;
    }
  }
  return true;
}
