/** Hash routes, so the app works from any folder on any static host. */
const trail: string[] = [];
let replacing = false;

export function startRouter(render: (path: string) => void): void {
  const onChange = () => {
    const path = location.hash.slice(1) || '/';
    if (replacing) trail.pop();
    replacing = false;
    if (trail.length > 1 && trail[trail.length - 2] === path) trail.pop();
    else if (trail[trail.length - 1] !== path) trail.push(path);
    render(path);
  };
  window.addEventListener('hashchange', onChange);
  onChange();
}

export function go(path: string): void {
  location.hash = path;
}

export function replace(path: string): void {
  replacing = true;
  location.replace(`#${path}`);
}

/** Goes to a parent screen, reusing history if we came from there. */
export function up(path: string): void {
  if (trail[trail.length - 2] === path) history.back();
  else replace(path);
}
