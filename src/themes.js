export const backrooms = {
  name: 'Backrooms', fog: '#292317', density: .085,
  sky: '#fff1c8', ground: '#655139', brightness: 2.2,
};

export const poolrooms = {
  name: 'Poolrooms', fog: '#86aaa7', density: .046,
  sky: '#e2fffb', ground: '#527c75', brightness: 2.45,
};

export const themes = [
  {
    name: 'Service Tunnels', style: 'pipes', height: 2.65, lightColor: '#ffc47a',
    fog: '#332221', density: .091, sky: '#f3bf8a', ground: '#3e292a', brightness: 1.85,
    layout: { size: 21, loops: .10, rooms: [[9, 7, 3, 3], [15, 15, 3, 3]] },
  },
  {
    name: 'The Archive', style: 'shelves', height: 3.6, lightColor: '#c3d9ff',
    fog: '#242334', density: .061, sky: '#c5d4ff', ground: '#4d333d', brightness: 2.1,
    layout: { size: 19, loops: .25, rooms: [[7, 3, 3, 5], [3, 11, 5, 3], [11, 11, 5, 5]] },
  },
  {
    name: 'Concrete Atrium', style: 'concrete', height: 7.2, lightColor: '#caffe3',
    fog: '#354243', density: .056, sky: '#e1f8eb', ground: '#344342', brightness: 2.15,
    layout: { size: 21, loops: .2, rooms: [[5, 5, 7, 5], [13, 3, 5, 7], [5, 13, 7, 5], [13, 13, 5, 5]] },
  },
];

export function selectTheme(remaining, previous) {
  if (!remaining.length) remaining = [...themes];
  const eligible = remaining.filter(theme => theme !== previous);
  const theme = eligible[Math.floor(Math.random() * eligible.length)];
  return { theme, remaining: remaining.filter(candidate => candidate !== theme) };
}

export function chaseSpeed(depth, seconds) {
  return 2.18 + 3.65 * (1 - Math.exp(-depth * .19)) + .35 * (1 - Math.exp(-seconds / 45));
}
