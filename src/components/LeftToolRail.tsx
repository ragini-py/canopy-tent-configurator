import { Upload, Type, Palette, SlidersHorizontal, Layers } from 'lucide-react';

export type ToolTabId = 'options' | 'uploads' | 'text' | 'background' | 'layers';

interface LeftToolRailProps {
  activeTool: ToolTabId | null;
  onSelectTool: (tool: ToolTabId) => void;
  layerCount: number;
}

const TOOLS: Array<{ id: ToolTabId; label: string; icon: typeof Upload }> = [
  { id: 'options', label: 'Options', icon: SlidersHorizontal },
  { id: 'uploads', label: 'Uploads', icon: Upload },
  { id: 'text', label: 'Text', icon: Type },
  { id: 'background', label: 'Background', icon: Palette },
  { id: 'layers', label: 'Layers', icon: Layers },
];

export function LeftToolRail({ activeTool, onSelectTool, layerCount }: LeftToolRailProps) {
  return (
    <aside
      className="z-20 flex shrink-0 flex-row gap-1 rounded-2xl border border-zinc-200/90 bg-white/95 p-1.5 shadow-lg backdrop-blur sm:flex-col"
      aria-label="Configurator tools"
    >
      {TOOLS.map((tool) => {
        const Icon = tool.icon;
        const active = activeTool === tool.id;
        return (
          <button
            key={tool.id}
            type="button"
            onClick={() => onSelectTool(tool.id)}
            className={`relative flex w-16 flex-col items-center justify-center gap-1 rounded-xl px-1.5 py-2.5 text-[11px] font-medium transition-all ${
              active
                ? 'bg-zinc-900 text-white shadow-sm'
                : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
            }`}
          >
            <Icon className="h-4 w-4" />
            <span>{tool.label}</span>
            {tool.id === 'layers' && layerCount > 0 && (
              <span
                className={`absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-bold ${
                  active ? 'bg-amber-400 text-zinc-950' : 'bg-zinc-200 text-zinc-700'
                }`}
              >
                {layerCount}
              </span>
            )}
          </button>
        );
      })}
    </aside>
  );
}
