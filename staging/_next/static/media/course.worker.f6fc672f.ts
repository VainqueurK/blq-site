import type {EncoreFrame} from './encore';
import {createCourse, type CourseMarker, type CourseTheme} from './course';
import {disk} from './prints';
import type {Brush} from './prints';

type InitMessage = {type: 'init'; canvas: OffscreenCanvas};
type ClearMessage = {type: 'clear'};
type DrawMessage = {
  type: 'draw';
  w: number;
  h: number;
  dpr: number;
  alt: number;
  focusY: number;
  time: number;
  speed: number;
  zoom: number;
  kick: number;
  goal: number;
  laneScale?: number;
  theme: CourseTheme;
  markers: CourseMarker[];
  encore?: EncoreFrame;
};

let canvas: OffscreenCanvas | null = null;
let ctx: OffscreenCanvasRenderingContext2D | null = null;
let render: ReturnType<typeof createCourse> | null = null;

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<InitMessage | ClearMessage | DrawMessage>) => void) | null;
  postMessage: (message: {type: 'done'}) => void;
};
scope.onmessage = (event: MessageEvent<InitMessage | ClearMessage | DrawMessage>) => {
  const message = event.data;
  if (message.type === 'init') {
    canvas = message.canvas;
    ctx = canvas.getContext('2d', {alpha: false});
    if (!ctx) return;
    const tile = new OffscreenCanvas(8, 8);
    const tileCtx = tile.getContext('2d');
    if (!tileCtx) return;
    disk(tileCtx as unknown as Brush, 2, 2, 1.45, '#0b070590');
    disk(tileCtx as unknown as Brush, 6, 6, 1.45, '#0b070590');
    const dots = ctx.createPattern(tile, 'repeat');
    if (!dots) return;
    render = createCourse(ctx as unknown as Brush, dots);
    return;
  }
  if (!canvas || !ctx || !render) {
    scope.postMessage({type: 'done'});
    return;
  }
  if (message.type === 'clear') {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    scope.postMessage({type: 'done'});
    return;
  }
  const pixelRatio = Math.min(3, Math.max(1, message.dpr));
  const pxW = Math.max(1, Math.round(message.w * pixelRatio));
  const pxH = Math.max(1, Math.round(message.h * pixelRatio));
  if (canvas.width !== pxW || canvas.height !== pxH) {
    canvas.width = pxW;
    canvas.height = pxH;
  }
  ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  render(
    message.w,
    message.h,
    message.alt,
    message.focusY,
    message.time,
    message.speed,
    message.zoom,
    message.kick,
    message.goal,
    message.laneScale,
    message.theme,
    message.markers,
    message.encore,
  );
  scope.postMessage({type: 'done'});
};

export {};
