// Fits the desktop tapes to the browser window (see stage.ts). The scale is a plain 2D transform,
// which the browser paints at its final size, so text stays sharp. Pointer positions are divided by
// the scale (useStageScale) wherever a component turns them into stage coordinates.
import { createContext, useContext, useEffect, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { stageSize } from './stage.ts';
import './stage.css';

const ScaleContext = createContext(1);

/** Screen pixels per stage pixel. */
export function useStageScale(): number {
  return useContext(ScaleContext);
}

function measure() {
  return stageSize(window.innerWidth, window.innerHeight);
}

export function Stage({ children }: { children: ReactNode }) {
  const [size, setSize] = useState(measure);
  useEffect(() => {
    const update = () => setSize(measure());
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);
  const style = {
    width: size.w,
    height: size.h,
    left: size.left,
    top: size.top,
    transform: `scale(${size.scale})`,
    '--stage-h': `${size.h}px`,
  } as CSSProperties;
  return (
    <div className="stage-viewport">
      <div className="stage" style={style}>
        <ScaleContext.Provider value={size.scale}>{children}</ScaleContext.Provider>
      </div>
    </div>
  );
}
