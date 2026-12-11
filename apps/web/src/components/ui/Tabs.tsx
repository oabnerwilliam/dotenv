import { Tabs as RadixTabs } from 'radix-ui';
import type { ReactNode } from 'react';

type TabsProps = {
  /** Nomeia a lista de abas para quem usa leitor de tela. */
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  tabs: { value: string; label: string; panel: ReactNode }[];
};

/**
 * Abas de uma mesma tela. O Radix cuida de `tablist`/`tab`/`tabpanel`, `aria-selected`,
 * `aria-controls`, do foco por setas, Home e End e de montar só o painel da aba marcada (a consulta
 * de uma aba não roda enquanto ela não é aberta). A marcada leva um sublinhado, além da cor.
 */
export function Tabs({ label, value, onValueChange, tabs }: TabsProps) {
  return (
    <RadixTabs.Root value={value} onValueChange={onValueChange} className="flex flex-col gap-4">
      <RadixTabs.List aria-label={label} className="flex border-b border-line-subtle">
        {tabs.map((tab) => (
          <RadixTabs.Trigger
            key={tab.value}
            value={tab.value}
            className="-mb-px min-h-11 flex-1 cursor-pointer border-b-2 border-transparent px-4 text-sm font-semibold text-fg-soft hover:bg-surface-hover-2 data-[state=active]:border-accent data-[state=active]:text-fg md:flex-none"
          >
            {tab.label}
          </RadixTabs.Trigger>
        ))}
      </RadixTabs.List>
      {tabs.map((tab) => (
        <RadixTabs.Content key={tab.value} value={tab.value} className="flex flex-col gap-4">
          {tab.panel}
        </RadixTabs.Content>
      ))}
    </RadixTabs.Root>
  );
}
