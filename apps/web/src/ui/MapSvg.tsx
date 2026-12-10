import { GameMap, SabotageView, TaskView } from '../game/types';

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

const ROOM_FILL = ['#1d2b42', '#1f2f3f', '#242a44', '#1b3446', '#26303a'];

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
  const roomColor = (id: string) => {
    let hash = 0;
    for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) % 997;
    return ROOM_FILL[hash % ROOM_FILL.length];
  };

  return (
    <svg
      viewBox={`-1 -1 ${map.width + 2} ${map.height + 2}`}
      className={`map-svg ${className}`}
      role="img"
      aria-label={`Map of ${map.name}`}
    >
      <rect x={-1} y={-1} width={map.width + 2} height={map.height + 2} fill="#070b16" />
      {map.areas.map((area) => (
        <g key={area.id}>
          <rect
            x={area.x}
            y={area.y}
            width={area.w}
            height={area.h}
            rx={area.kind === 'room' ? 1.2 : 0.5}
            fill={area.kind === 'room' ? roomColor(area.id) : '#141d2c'}
            stroke={area.kind === 'room' ? '#33486a' : '#22314a'}
            strokeWidth={0.14}
          />
          {labels && area.kind === 'room' && (
            <text
              x={area.x + area.w / 2}
              y={area.y + area.h / 2}
              fill="#a9bedd"
              fontSize={1.08}
              fontWeight={700}
              textAnchor="middle"
              dominantBaseline="middle"
              style={{ letterSpacing: '0.01em' }}
            >
              {area.name.toUpperCase()}
            </text>
          )}
        </g>
      ))}

      {vents &&
        map.vents.map((network) =>
          network.points.map((p, i) => (
            <rect key={`${network.id}-${i}`} x={p.x - 0.7} y={p.y - 0.5} width={1.4} height={1} rx={0.2} fill="#51c9ff" opacity={0.55} />
          )),
        )}

      {emergency && (
        <g>
          <circle cx={map.emergency.x} cy={map.emergency.y} r={1.1} fill="#ff5b63" opacity={0.25} />
          <circle cx={map.emergency.x} cy={map.emergency.y} r={0.62} fill="#ff5b63" stroke="#ffd0d2" strokeWidth={0.12} />
        </g>
      )}

      {tasks.map((task) =>
        task.done ? null : (
          <g key={task.id}>
            <circle cx={task.x} cy={task.y} r={0.85} fill="#ffd447" opacity={0.22} />
            <circle cx={task.x} cy={task.y} r={0.38} fill="#ffd447" stroke="#3a2d00" strokeWidth={0.1} />
          </g>
        ),
      )}

      {sabotage?.fixes.map((fix) => (
        <g key={fix.id}>
          <circle cx={fix.x} cy={fix.y} r={1.15} fill={fix.engaged ? '#5ee0a0' : '#ff7b45'} opacity={0.3} />
          <circle cx={fix.x} cy={fix.y} r={0.55} fill={fix.engaged ? '#5ee0a0' : '#ff7b45'} stroke="#1a0f06" strokeWidth={0.1} />
        </g>
      ))}

      {you && (
        <g>
          <circle cx={you.x} cy={you.y} r={1.5} fill="#ffffff" opacity={0.18} />
          <circle cx={you.x} cy={you.y} r={0.7} fill="#ffffff" stroke="#0b1220" strokeWidth={0.16} />
        </g>
      )}
    </svg>
  );
}
