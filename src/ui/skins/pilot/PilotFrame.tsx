// GhostPilot: the original handheld skin for phones (designs/retro-os/PDA*.dc.html).
import type { ReactNode } from 'react';
import './pilot.css';

export type PilotButton = 'receiver' | 'listen' | 'up' | 'down' | 'operator' | 'mailbag';

export interface PilotFrameProps {
  readonly status: string;
  readonly statusOn?: boolean;
  readonly active?: PilotButton;
  readonly onButton?: (button: PilotButton) => void;
  readonly disabled?: readonly PilotButton[];
  readonly children: ReactNode;
}

export function PilotFrame({ status, statusOn = false, active, onButton, disabled = [], children }: PilotFrameProps) {
  const hw = (button: PilotButton, label: string) => (
    <button
      type="button"
      className={`pilot-hw${active === button ? ' pilot-hw--active' : ''}`}
      aria-label={label}
      aria-pressed={active === button}
      disabled={disabled.includes(button)}
      title={disabled.includes(button) ? `${label} (not in this demo build)` : label}
      onClick={() => onButton?.(button)}
    />
  );
  return (
    <div className="pilot-stage">
      <div className="pilot">
        <div className="pilot-top">
          <span className="pilot-brand">GhostPilot</span>
          <span className={`pilot-status${statusOn ? ' pilot-status--on' : ''}`}>{status}</span>
        </div>
        <div className="pilot-bezel">
          <div className="pilot-lcd">{children}</div>
        </div>
        <div className="pilot-buttons">
          {hw('receiver', 'Receiver')}
          {hw('listen', 'Listen')}
          <div className="pilot-rocker">
            <button type="button" className="pilot-rocker-up" aria-label="Page up" onClick={() => onButton?.('up')} />
            <button type="button" className="pilot-rocker-down" aria-label="Page down" onClick={() => onButton?.('down')} />
          </div>
          {hw('operator', 'Operator')}
          {hw('mailbag', 'Mailbag')}
        </div>
      </div>
    </div>
  );
}
