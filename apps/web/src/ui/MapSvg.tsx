import { GameMap, SabotageView, TaskView, TASK_CATEGORY_COLORS } from '../game/types';

interface Props {
  map: GameMap;
  tasks?: TaskView[];
  you?: { x: number; y: number } | null;
  sabotage?: SabotageView | null;
  vents?: boolean;
  labels?: boolean;
  emergency?: boolean;
  className?: string;
}

interface RoomStyle {
  fill: string;
  trim: string;
}

/** Room colours follow the ship plan: warm hub, cool medical, grey service rooms. */
const ROOM_STYLE: Record<string, RoomStyle> = {
  cafeteria: { fill: '#3a434f', trim: '#ffd447' },
  weapons: { fill: '#37333f', trim: '#ff8b6b' },
  navigation: { fill: '#2a3a4e', trim: '#7fb2ff' },
  medbay: { fill: '#2a3f47', trim: '#5ee0a0' },
  o2: { fill: '#2a3d49', trim: '#7df0bc' },
  shields: { fill: '#2b3c50', trim: '#6fc9ff' },
  communications: { fill: '#323850', trim: '#b28dff' },
  storage: { fill: '#383d42', trim: '#ffb86b' },
  admin: { fill: '#3a404b', trim: '#ffd447' },
  electrical: { fill: '#333a3d', trim: '#ffcf5c' },
  security: { fill: '#2d3b4a', trim: '#9fb4ff' },
  reactor: { fill: '#26404a', trim: '#62ffd4' },
  'upper-engine': { fill: '#313a42', trim: '#ff9a5c' },
  'lower-engine': { fill: '#313a42', trim: '#ff9a5c' },
};

const FALLBACK: RoomStyle[] = [
  { fill: '#2b3546', trim: '#5f7ea6' },
  { fill: '#2e3a48', trim: '#7c93b3' },
  { fill: '#28333f', trim: '#88a4c7' },
];

function styleFor(id: string): RoomStyle {
  const known = ROOM_STYLE[id];
  if (known) return known;
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) % 997;
  return FALLBACK[hash % FALLBACK.length];
}

/** The whole ship in one SVG. Used in the lobby and in the in-game map. */
export function MapSvg({
  map,
  tasks = [],
  you = null,
  sabotage = null,
  vents = false,
  labels = true,
  emergency = true,
  className = '',
}: Props) {
  const rooms = map.areas.filter((area) => area.kind === 'room');
  const corridors = map.areas.filter((area) => area.kind !== 'room');

  return (
    <svg
      viewBox={`-1.5 -1.5 ${map.width + 3} ${map.height + 3}`}
      className={`map-svg ${className}`}
      role="img"
      aria-label={`Map of ${map.name}`}
    >
      <defs>
        <pattern id="map-grid" width="4" height="4" patternUnits="userSpaceOnUse">
          <path d="M4 0H0V4" fill="none" stroke="rgba(126,165,214,0.07)" strokeWidth="0.08" />
        </pattern>
        <radialGradient id="map-space" cx="50%" cy="45%" r="70%">
          <stop offset="0%" stopColor="#0b1320" />
          <stop offset="100%" stopColor="#05080f" />
        </radialGradient>
      </defs>

      <rect x={-1.5} y={-1.5} width={map.width + 3} height={map.height + 3} fill="url(#map-space)" />
      <rect x={-1.5} y={-1.5} width={map.width + 3} height={map.height + 3} fill="url(#map-grid)" />

      {/* Hull shadow under every part of the ship. */}
      <g opacity={0.55}>
        {map.areas.map((area) => (
          <rect
            key={`shadow-${area.id}`}
            x={area.x + 0.22}
            y={area.y + 0.32}
            width={area.w}
            height={area.h}
            rx={area.kind === 'room' ? 1.4 : 0.5}
            fill="#000"
          />
        ))}
      </g>

      {/* Corridors first, so rooms sit on top of their joins. */}
      {corridors.map((area) => (
        <g key={area.id}>
          <rect
            x={area.x}
            y={area.y}
            width={area.w}
            height={area.h}
            rx={0.5}
            fill="#151f2d"
            stroke="#22314a"
            strokeWidth={0.12}
          />
          <line
            x1={area.x + area.w * 0.5}
            y1={area.y + 0.3}
            x2={area.x + area.w * 0.5}
            y2={area.y + area.h - 0.3}
            stroke="rgba(126,165,214,0.16)"
            strokeWidth={0.14}
            strokeDasharray="0.5 0.6"
          />
        </g>
      ))}

      {rooms.map((area) => {
        const style = styleFor(area.id);
        const label = area.name.toUpperCase();
        const size = Math.min(0.8, (area.w - 1.6) / Math.max(2, label.length * 0.66));
        return (
          <g key={area.id}>
            <rect
              x={area.x}
              y={area.y}
              width={area.w}
              height={area.h}
              rx={1.4}
              fill={style.fill}
              stroke={style.trim}
              strokeOpacity={0.32}
              strokeWidth={0.18}
            />
            <rect
              x={area.x + 0.55}
              y={area.y + 0.5}
              width={area.w - 1.1}
              height={0.16}
              rx={0.08}
              fill={style.trim}
              opacity={0.55}
            />
            {labels && (
              <text
                x={area.x + area.w / 2}
                y={area.y + Math.max(1.15, area.h * 0.22)}
                fill="#e6eefb"
                fontSize={size}
                fontWeight={700}
                textAnchor="middle"
                dominantBaseline="middle"
                style={{ letterSpacing: '0.06em', paintOrder: 'stroke', stroke: 'rgba(5,9,16,0.65)', strokeWidth: 0.24 }}
              >
                {label}
              </text>
            )}
          </g>
        );
      })}

      {vents &&
        map.vents.map((network) => (
          <g key={network.id}>
            {network.points.length > 1 && (
              <polyline
                points={network.points.map((p) => `${p.x},${p.y}`).join(' ')}
                fill="none"
                stroke="#51c9ff"
                strokeOpacity={0.2}
                strokeWidth={0.11}
                strokeDasharray="0.7 0.55"
              />
            )}
            {network.points.map((p, i) => (
              <g key={`${network.id}-${i}`}>
                <rect x={p.x - 0.72} y={p.y - 0.52} width={1.44} height={1.04} rx={0.2} fill="#0c2233" stroke="#51c9ff" strokeOpacity={0.7} strokeWidth={0.12} />
                {[-0.2, 0, 0.2].map((dy) => (
                  <line key={dy} x1={p.x - 0.4} y1={p.y + dy} x2={p.x + 0.4} y2={p.y + dy} stroke="#7fdcff" strokeOpacity={0.55} strokeWidth={0.09} />
                ))}
              </g>
            ))}
          </g>
        ))}

      {emergency && (
        <g>
          <circle cx={map.emergency.x} cy={map.emergency.y} r={1.35} fill="#ff5b63" opacity={0.14} />
          <circle cx={map.emergency.x} cy={map.emergency.y} r={0.74} fill="#ff5b63" stroke="#ffd0d2" strokeWidth={0.13} />
          <circle cx={map.emergency.x} cy={map.emergency.y} r={0.74} fill="none" stroke="#ff8b90" strokeWidth={0.1} opacity={0.7}>
            <animate attributeName="r" values="0.8;1.6;0.8" dur="2.4s" repeatCount="indefinite" />
            <animate attributeName="opacity" values="0.6;0;0.6" dur="2.4s" repeatCount="indefinite" />
          </circle>
        </g>
      )}

      {tasks.map((task) => {
        if (task.done) return null;
        const color = TASK_CATEGORY_COLORS[task.category] ?? '#ffd447';
        const s = 0.34;
        return (
          <g key={task.id}>
            <circle cx={task.x} cy={task.y} r={0.95} fill={color} opacity={0.16} />
            <path
              d={`M${task.x} ${task.y - s}L${task.x + s} ${task.y}L${task.x} ${task.y + s}L${task.x - s} ${task.y}Z`}
              fill={color}
              stroke="#0a1220"
              strokeWidth={0.11}
            />
          </g>
        );
      })}

      {sabotage?.fixes.map((fix) => (
        <g key={fix.id}>
          <circle cx={fix.x} cy={fix.y} r={1.25} fill={fix.engaged ? '#5ee0a0' : '#ff7b45'} opacity={0.24} />
          <circle cx={fix.x} cy={fix.y} r={0.5} fill={fix.engaged ? '#5ee0a0' : '#ff7b45'} stroke="#120a05" strokeWidth={0.11} />
          <text x={fix.x} y={fix.y + 0.02} fill="#1a0d05" fontSize={0.62} fontWeight={800} textAnchor="middle" dominantBaseline="middle">
            !
          </text>
        </g>
      ))}

      {you && (
        <g>
          <circle cx={you.x} cy={you.y} r={0.85} fill="#ffffff" stroke="#0b1220" strokeWidth={0.16} />
          <circle cx={you.x} cy={you.y} r={1} fill="none" stroke="#ffffff" strokeWidth={0.14}>
            <animate attributeName="r" values="1;2.1;2.1" dur="1.8s" repeatCount="indefinite" />
            <animate attributeName="opacity" values="0.85;0;0" dur="1.8s" repeatCount="indefinite" />
          </circle>
        </g>
      )}
    </svg>
  );
}
