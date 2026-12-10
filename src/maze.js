export const SIZE = 17;
export const CELL = 3.25;
const steps = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export const start = [1, 1];
export const center = cell => (cell + 0.5) * CELL;
export const gridCell = position => Math.floor(position / CELL);
export const isOpen = (grid, x, z) => grid[z]?.[x] === 0;

export function flood(grid, origin) {
  const distances = grid.map(row => row.map(() => -1));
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

function openRect(grid, x, z, width, depth) {
  for (let row = z; row < z + depth; row++) {
    grid[row].fill(0, x, x + width);
  }
}

export function generateMaze({ size = SIZE, loops = .13, rooms = [] } = {}) {
  const grid = Array.from({ length: size }, () => Array(size).fill(1));
  const stack = [start];
  grid[1][1] = 0;
  while (stack.length) {
    const [x, z] = stack.at(-1);
    const choices = steps.filter(([dx, dz]) => {
      const nx = x + dx * 2;
      const nz = z + dz * 2;
      return nx > 0 && nz > 0 && nx < size - 1 && nz < size - 1 && grid[nz][nx] === 1;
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
  for (let z = 1; z < size - 1; z++) {
    for (let x = 1; x < size - 1; x++) {
      if ((x + z) % 2 === 1 && Math.random() < loops) grid[z][x] = 0;
    }
  }
  for (const [x, z, width, depth] of rooms) {
    openRect(grid, x, z, width, depth);
  }
  openRect(grid, 1, 1, 3, 3);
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
  const size = 25;
  const rooms = [[3, 1, 5, 5]];
  const pools = [{ left: 5, right: 6, front: 2, back: 3 }];
  const water = Array.from({ length: size }, () => Array(size).fill(false));
  for (const z of [5, 11, 17]) {
    for (const x of [3, 11, 19]) {
      if (x !== 3 && Math.random() < .3) continue;
      rooms.push([x, z, 5, 5]);
      const left = x + 1;
      const front = z + 1;
      const right = left + 1 + Number(Math.random() > .35);
      const back = front + 1 + Number(Math.random() > .35);
      pools.push({ left, right, front, back });
    }
  }
  for (const { left, right, front, back } of pools) {
    for (let row = front; row <= back; row++) water[row].fill(true, left, right + 1);
  }
  return { ...generateMaze({ size, loops: .09, rooms }), pools, water };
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
