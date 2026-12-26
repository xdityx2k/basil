// Moving around, and opening the new ticket sheet from anywhere.
export const go = (r) => { location.hash = r; };
let open = () => {};
export const onCompose = (f) => (open = f);
export const compose = (init) => open(init);
