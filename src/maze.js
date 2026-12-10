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
  const { distances, queue } = flood(grid, start);
  const exit = queue.at(-1);
  const spawnCells = queue.filter(([x, z]) => distances[z][x] === 8);
  const hunter = spawnCells[Math.floor(Math.random() * spawnCells.length)];
  return { grid, exit, hunter };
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
