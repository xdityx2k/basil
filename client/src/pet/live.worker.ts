import { Live, type Said, type Start } from './live.ts';

let live: Live | undefined;
addEventListener('message', ({ data }: MessageEvent<Start | Said>) => {
  if (data.is === 'start') live = new Live(data, (works) => postMessage(works));
  else live?.hear(data);
});
