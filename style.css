* { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      overflow: hidden;
      background: #101820;
      font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
      color: #f8fafc;
      user-select: none;
    }

    /* --- Cab Windshield Frame Overlay --- */
    #cab-frame {
      position: fixed;
      inset: 0;
      z-index: 8;
      pointer-events: none;
    }

    /* Light at the end of the tunnel (projected from exit portal) */
    #tunnel-exit-light {
      position: fixed;
      left: 50%;
      top: 42%;
      width: 180px;
      height: 180px;
      border-radius: 50%;
      transform: translate(-50%, -50%) scale(0.2);
      opacity: 0;
      z-index: 7;
      pointer-events: none;
      background: radial-gradient(
        circle,
        rgba(255, 253, 240, 1) 0%,
        rgba(224, 242, 254, 0.88) 32%,
        rgba(158, 197, 230, 0.35) 62%,
        rgba(158, 197, 230, 0) 100%
      );
      box-shadow:
        0 0 45px rgba(255, 252, 232, 0.85),
        0 0 110px rgba(186, 230, 253, 0.55);
      will-change: left, top, transform, opacity;
    }

    /* Top cab roof overhang & sun visor */
    #cab-roof {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: 54px;
      background: linear-gradient(180deg, #0b0f14 0%, #171e26 78%, #090d11 100%);
      border-bottom: 3px solid #26303d;
      box-shadow: 0 10px 28px rgba(0, 0, 0, 0.65);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 20px;
      padding: 0 28px;
    }

    .cab-badge {
      display: flex;
      align-items: center;
      gap: 10px;
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #cbd5e1;
      flex-shrink: 0;
    }

    .rhb-pill {
      background: #dc2626;
      color: #fff;
      padding: 2px 8px;
      border-radius: 3px;
      font-weight: 800;
      letter-spacing: 0.06em;
      font-size: 11px;
    }

    #tunnel-banner {
      display: none;
      align-items: center;
      gap: 6px;
      background: rgba(251, 191, 36, 0.14);
      border: 1px solid rgba(251, 191, 36, 0.45);
      color: #fde68a;
      font-size: 10.5px;
      font-weight: 700;
      letter-spacing: 0.07em;
      text-transform: uppercase;
      padding: 3px 9px;
      border-radius: 4px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      flex-shrink: 0;
    }
    #tunnel-banner.active {
      display: inline-flex;
    }

    /* --- Overhead Transit Line & Progress Bar --- */
    #route-tracker {
      position: relative;
      flex: 1;
      min-width: 0;
      height: 38px;
      display: flex;
      flex-direction: column;
      justify-content: center;
    }

    .route-bar-wrap {
      position: relative;
      width: 100%;
      height: 14px;
      display: flex;
      align-items: center;
    }

    #route-track-base {
      position: absolute;
      left: 0;
      right: 0;
      height: 4px;
      background: #273344;
      border-radius: 2px;
    }

    #route-progress-fill {
      position: absolute;
      left: 0;
      width: 0%;
      height: 4px;
      background: linear-gradient(90deg, #dc2626, #f87171);
      border-radius: 2px;
      box-shadow: 0 0 8px rgba(239, 68, 68, 0.55);
    }

    #route-train-dot {
      position: absolute;
      left: 0%;
      width: 11px;
      height: 11px;
      border-radius: 50%;
      background: #facc15;
      border: 2px solid #090d11;
      box-shadow: 0 0 8px rgba(250, 204, 21, 0.9);
      transform: translateX(-50%);
      z-index: 3;
    }

    #route-stations {
      position: relative;
      width: 100%;
      height: 18px;
    }

    .station-stop {
      position: absolute;
      top: 0;
      transform: translateX(-50%);
      display: flex;
      flex-direction: column;
      align-items: center;
      white-space: nowrap;
    }

    .station-stop.is-first {
      transform: translateX(0%);
      align-items: flex-start;
    }

    .station-stop.is-last {
      transform: translateX(-100%);
      align-items: flex-end;
    }

    .station-pip {
      position: absolute;
      top: -11px;
      width: 9px;
      height: 9px;
      border-radius: 50%;
      background: #0f172a;
      border: 2px solid #94a3b8;
      z-index: 2;
      transition: border-color 0.2s ease, background 0.2s ease;
    }

    .station-stop.halt .station-pip {
      width: 7px;
      height: 7px;
      top: -10px;
    }

    .station-stop.passed .station-pip {
      background: #dc2626;
      border-color: #fca5a5;
    }

    .station-name {
      font-size: 9.5px;
      font-weight: 700;
      letter-spacing: 0.05em;
      text-transform: uppercase;
      color: #94a3b8;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      margin-top: 2px;
      transition: color 0.2s ease;
    }

    .station-stop.halt .station-name {
      font-weight: 600;
      color: #64748b;
    }

    .station-stop.passed .station-name {
      color: #e2e8f0;
    }

    /* Left & right angled A-pillars */
    .cab-pillar {
      position: absolute;
      top: 0;
      bottom: 0;
      width: 44px;
      background: linear-gradient(90deg, #0a0e13, #1a222c 55%, #0c1016);
      box-shadow: 0 0 30px rgba(0, 0, 0, 0.8);
    }
    .cab-pillar.left {
      left: 0;
      border-right: 2px solid #283240;
      transform: skewX(-2.2deg);
      transform-origin: top left;
    }
    .cab-pillar.right {
      right: 0;
      border-left: 2px solid #283240;
      transform: skewX(2.2deg);
      transform-origin: top right;
    }

    #weatherSelect option {
      background: #161d26;
      color: #f8fafc;
    }

    /* Subtle windshield wiper parked at bottom center-right */
    #wiper-blade {
      position: absolute;
      bottom: 168px;
      left: 56%;
      width: 240px;
      height: 5px;
      background: linear-gradient(90deg, #0f172a, #334155);
      border-radius: 3px;
      transform: rotate(-8deg);
      transform-origin: left center;
      opacity: 0.85;
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.5);
    }

    /* --- Lower Cab Control Desk (Dashboard) --- */
    #cab-desk {
      position: fixed;
      left: 0;
      right: 0;
      bottom: 0;
      height: 176px;
      z-index: 12;
      background:
        radial-gradient(ellipse at 50% 0%, rgba(56, 189, 248, 0.07), transparent 65%),
        linear-gradient(180deg, #1e2631 0%, #131920 22%, #0c1015 100%);
      border-top: 4px solid #334155;
      box-shadow: 0 -14px 36px rgba(0, 0, 0, 0.78);
      display: grid;
      grid-template-columns: 290px 1fr 310px;
      gap: 14px;
      padding: 12px 48px 14px;
      align-items: stretch;
    }

    .desk-panel {
      background: linear-gradient(180deg, #161d26 0%, #0f141b 100%);
      border: 1px solid #2b3646;
      border-radius: 10px;
      padding: 10px 14px;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06), 0 4px 12px rgba(0, 0, 0, 0.45);
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }

    .panel-label {
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: #64748b;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    /* --- Left Panel: Master Controller Lever & Speed/Brake Buttons --- */
    .throttle-layout {
      display: flex;
      align-items: center;
      gap: 14px;
      height: 100%;
      padding-top: 4px;
    }

    .lever-housing {
      position: relative;
      width: 84px;
      height: 118px;
      background: #090d12;
      border: 2px solid #2d3848;
      border-radius: 8px;
      box-shadow: inset 0 4px 12px rgba(0, 0, 0, 0.85);
      cursor: ns-resize;
      touch-action: none;
      flex-shrink: 0;
    }

    /* Vertical slot */
    .lever-slot {
      position: absolute;
      left: 50%;
      top: 12px;
      bottom: 12px;
      width: 10px;
      transform: translateX(-50%);
      background: #030507;
      border-radius: 5px;
      border: 1px solid #1e293b;
    }

    /* Zero / Coast detent tick */
    .lever-zero-mark {
      position: absolute;
      left: 10px;
      right: 10px;
      top: 50%;
      height: 2px;
      background: #38bdf8;
      opacity: 0.55;
      transform: translateY(-50%);
      pointer-events: none;
    }

    .lever-scale {
      position: absolute;
      right: 6px;
      top: 8px;
      bottom: 8px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      font-size: 9px;
      font-weight: 700;
      font-family: ui-monospace, monospace;
      pointer-events: none;
    }
    .lever-scale .pwr { color: #38bdf8; }
    .lever-scale .cst { color: #94a3b8; }
    .lever-scale .brk { color: #f87171; }

    /* Draggable T-Handle */
    #lever-handle {
      position: absolute;
      left: 6px;
      right: 6px;
      top: 50%;
      height: 24px;
      transform: translateY(-50%);
      background: linear-gradient(180deg, #ef4444 0%, #b91c1c 65%, #7f1d1d 100%);
      border: 1px solid #fca5a5;
      border-radius: 5px;
      box-shadow: 0 4px 10px rgba(0, 0, 0, 0.85);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 9px;
      font-weight: 800;
      letter-spacing: 0.08em;
      color: #fff;
      cursor: grab;
    }
    #lever-handle:active { cursor: grabbing; }

    .throttle-buttons {
      display: flex;
      flex-direction: column;
      gap: 6px;
      flex: 1;
    }

    .cab-btn {
      border: 1px solid #334155;
      border-radius: 6px;
      padding: 7px 10px;
      font-size: 11.5px;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: #f8fafc;
      background: linear-gradient(180deg, #273242, #1a222e);
      cursor: pointer;
      box-shadow: 0 2px 5px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.08);
      transition: transform 0.06s ease, filter 0.12s ease;
    }
    .cab-btn:hover { filter: brightness(1.14); }
    .cab-btn:active { transform: translateY(1px); }

    .cab-btn.power {
      background: linear-gradient(180deg, #0284c7, #0369a1);
      border-color: #38bdf8;
    }
    .cab-btn.brake {
      background: linear-gradient(180deg, #dc2626, #991b1b);
      border-color: #f87171;
    }
    .cab-btn.coast {
      background: linear-gradient(180deg, #334155, #1e293b);
      font-size: 10.5px;
      padding: 5px 8px;
    }

    /* --- Center Panel: Instruments (Speedometer, Altimeter, Gradient) --- */
    .instruments-grid {
      display: grid;
      grid-template-columns: 1fr 1fr 1fr;
      gap: 12px;
      height: 100%;
      align-items: center;
      padding-top: 4px;
    }

    .gauge-box {
      background: #070b10;
      border: 1.5px solid #263242;
      border-radius: 8px;
      height: 112px;
      padding: 8px 10px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: space-between;
      box-shadow: inset 0 3px 10px rgba(0, 0, 0, 0.85);
      position: relative;
    }

    .gauge-title {
      font-size: 9.5px;
      font-weight: 700;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: #64748b;
    }

    .gauge-readout {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 28px;
      font-weight: 800;
      line-height: 1;
      color: #38bdf8;
      text-shadow: 0 0 12px rgba(56, 189, 248, 0.35);
    }

    .gauge-readout.alt {
      color: #34d399;
      text-shadow: 0 0 12px rgba(52, 211, 153, 0.35);
    }

    .gauge-readout.grad {
      color: #fbbf24;
      font-size: 23px;
      text-shadow: 0 0 12px rgba(251, 191, 36, 0.3);
    }

    .gauge-unit {
      font-size: 10.5px;
      font-weight: 600;
      color: #94a3b8;
    }

    .bar-track {
      width: 100%;
      height: 6px;
      background: #16202c;
      border-radius: 3px;
      overflow: hidden;
    }

    .bar-fill {
      height: 100%;
      width: 0%;
      background: linear-gradient(90deg, #0284c7, #38bdf8);
      transition: width 0.1s linear;
    }
    .bar-fill.alt {
      background: linear-gradient(90deg, #059669, #34d399);
    }

    /* --- Right Panel: Prominent Reverse, Sound On/Off, Pause --- */
    .right-controls {
      display: flex;
      flex-direction: column;
      gap: 8px;
      height: 100%;
      justify-content: center;
      padding-top: 2px;
    }

    #reverseBtn {
      width: 100%;
      padding: 11px 14px;
      font-size: 13px;
      font-weight: 800;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      border-radius: 7px;
      border: 2px solid #f59e0b;
      background: linear-gradient(180deg, #d97706, #92400e);
      color: #fffbeb;
      box-shadow: 0 0 16px rgba(245, 158, 11, 0.32), inset 0 1px 0 rgba(255, 255, 255, 0.25);
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    #reverseBtn.reversed {
      border-color: #ef4444;
      background: linear-gradient(180deg, #dc2626, #7f1d1d);
      box-shadow: 0 0 18px rgba(239, 68, 68, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.25);
    }

    .dir-lamp {
      display: inline-block;
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: #fef08a;
      box-shadow: 0 0 8px #fef08a;
    }

    .secondary-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
    }

    #soundBtn.active {
      border-color: #34d399;
      background: linear-gradient(180deg, #059669, #065f46);
      color: #ecfdf5;
    }

    /* --- Cab Navigation Screen (MapLibre Inset) --- */
    #minimap-wrap {
      position: fixed;
      right: 54px;
      bottom: 190px;
      z-index: 10;
      width: 245px;
      height: 175px;
      border-radius: 10px;
      overflow: hidden;
      border: 3px solid #263242;
      box-shadow: 0 10px 28px rgba(0, 0, 0, 0.65);
      background: #1e293b;
    }
    #minimap { width: 100%; height: 100%; }
    #minimap-label {
      position: absolute;
      top: 6px;
      left: 6px;
      z-index: 2;
      background: rgba(11, 15, 20, 0.85);
      color: #7dd3fc;
      border: 1px solid rgba(125, 211, 252, 0.25);
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      padding: 2px 7px;
      border-radius: 4px;
      pointer-events: none;
    }

    @media (max-width: 960px) {
      #cab-desk {
        grid-template-columns: 230px 1fr 230px;
        padding: 10px 16px;
        height: 168px;
      }
      .cab-pillar { width: 16px; }
      #minimap-wrap { width: 200px; height: 140px; right: 22px; bottom: 178px; }
    }


    /* --- Speed limit roundel & advisory --- */
    #speed-advisory {
      position: fixed;
      top: 66px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 9;
      display: flex;
      align-items: center;
      gap: 10px;
      pointer-events: none;
    }
    #limit-roundel {
      width: 46px;
      height: 46px;
      border-radius: 50%;
      background: #fff;
      border: 5px solid #d71920;
      color: #101820;
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 800;
      font-size: 17px;
      box-shadow: 0 3px 10px rgba(0, 0, 0, 0.6);
    }
    #limit-roundel.hidden { display: none; }
    #speed-warning {
      display: none;
      padding: 8px 16px;
      border-radius: 6px;
      font-size: 13px;
      font-weight: 800;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #fff;
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.6);
    }
    #speed-warning.fast {
      display: block;
      background: rgba(220, 38, 38, 0.92);
      border: 1px solid #fca5a5;
      animation: advisory-pulse 0.7s ease-in-out infinite alternate;
    }
    #speed-warning.slow {
      display: block;
      background: rgba(217, 119, 6, 0.92);
      border: 1px solid #fcd34d;
    }
    @keyframes advisory-pulse { from { opacity: 1; } to { opacity: 0.55; } }
    #speedReadout.over { color: #f87171; text-shadow: 0 0 12px rgba(248, 113, 113, 0.5); }
    #speedReadout.under { color: #fbbf24; text-shadow: 0 0 12px rgba(251, 191, 36, 0.4); }


    /* --- Signal & passenger panel --- */
    #station-panel {
      position: fixed;
      top: 66px;
      left: 60px;
      z-index: 9;
      width: 210px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      pointer-events: none;
    }
    #signal-row, #pax-row {
      background: rgba(11, 15, 20, 0.86);
      border: 1px solid #2b3646;
      border-radius: 8px;
      padding: 8px 10px;
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.55);
    }
    #signal-row { display: flex; align-items: center; gap: 10px; }
    #signal-row.hidden { display: none; }
    #signal-head {
      display: flex;
      flex-direction: column;
      gap: 4px;
      background: #05070a;
      border: 1px solid #2d3848;
      border-radius: 6px;
      padding: 5px;
    }
    .sig-lamp {
      width: 13px;
      height: 13px;
      border-radius: 50%;
      background: #1c232c;
      transition: background 0.2s ease, box-shadow 0.2s ease;
    }
    .sig-lamp.red.lit { background: #ff2a1a; box-shadow: 0 0 10px #ff2a1a; }
    .sig-lamp.green.lit { background: #22ff66; box-shadow: 0 0 10px #22ff66; }
    #signalText {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.05em;
      text-transform: uppercase;
      color: #e2e8f0;
      line-height: 1.3;
    }
    #signalText.danger { color: #fca5a5; }
    #signalText.clear { color: #86efac; }
    #signalText.spad { color: #fff; animation: advisory-pulse 0.5s ease-in-out infinite alternate; }

    .pax-top {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: #64748b;
    }
    #paxDelta {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      color: #94a3b8;
      letter-spacing: 0;
    }
    .pax-count {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 26px;
      font-weight: 800;
      color: #e2e8f0;
      line-height: 1.15;
    }
    .pax-bar {
      height: 5px;
      background: #16202c;
      border-radius: 3px;
      overflow: hidden;
      margin: 2px 0 5px;
    }
    #paxBar {
      height: 100%;
      width: 0%;
      background: linear-gradient(90deg, #059669, #34d399);
      transition: width 0.25s linear;
    }
    #paxStatus {
      font-size: 10.5px;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: #94a3b8;
    }
    #pax-row.active { border-color: #34d399; box-shadow: 0 0 16px rgba(52, 211, 153, 0.25); }
    #pax-row.active #paxStatus { color: #6ee7b7; }
    #pax-row.closing #paxStatus { color: #fbbf24; }

    @media (max-width: 960px) {
      #station-panel { left: 28px; width: 180px; }
    }
