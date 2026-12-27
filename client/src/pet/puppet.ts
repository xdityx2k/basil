// The strings from the page to a pet, wherever it is drawn.
import type { PetKind } from '../../../shared/model.ts';
import type { Live, Said, Start } from './live.ts';

const RETINA = 2;

export class Puppet {
  readonly canvas: HTMLCanvasElement;
  readonly #worker?: Worker;
  #live?: Live;
  readonly #early: Said[] = [];
  readonly #watch: ResizeObserver;

  constructor(canvas: HTMLCanvasElement, kind: PetKind, onReady: (works: boolean) => void) {
    this.canvas = canvas;
    const start = { is: 'start', kind, url: new URL(`pets/${kind}.json`, document.baseURI).href } as const;
    if (typeof canvas.transferControlToOffscreen === 'function' && typeof Worker === 'function') {
      this.#worker = new Worker(new URL('./live.worker.ts', import.meta.url), { type: 'module' });
      this.#worker.onmessage = ({ data }: MessageEvent<boolean>) => onReady(data);
      this.#worker.onerror = () => onReady(false);
      const off = canvas.transferControlToOffscreen();
      this.#worker.postMessage({ ...start, canvas: off } satisfies Start, [off]);
    } else {
      // The page itself has to draw it, so only now does it need to know how.
      void import('./live.ts').then(({ Live }) => {
        if (this.#ended) return;
        this.#live = new Live({ ...start, canvas }, onReady);
        this.#early.splice(0).forEach((s) => this.#live!.hear(s));
      });
    }
    this.#watch = new ResizeObserver(() => this.#fit());
    this.#watch.observe(canvas);
  }
  tell(what: Said) {
    if (this.#worker) this.#worker.postMessage(what);
    else if (this.#live) this.#live.hear(what);
    else this.#early.push(what);
  }
  #fit() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    const by = Math.min(RETINA, devicePixelRatio || 1);
    if (w && h) this.tell({ is: 'size', width: Math.round(w * by), height: Math.round(h * by) });
  }
  #ended = false;
  end() {
    this.#ended = true;
    this.#watch.disconnect();
    this.#worker?.terminate();
    this.#live?.end();
  }
}
