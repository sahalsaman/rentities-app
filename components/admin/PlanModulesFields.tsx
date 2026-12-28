"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { LIVE_MODULE_KEYS, PLAN_LIMITS, PLAN_MODULE_GROUPS, PLAN_MODULES, type PlanLimitKey } from "@/lib/plan-modules";

interface Props {
  limits: Record<PlanLimitKey, string>;
  modules: string[];
  onLimitChange: (key: PlanLimitKey, value: string) => void;
  onModulesChange: (modules: string[]) => void;
}

/** The part of the plan form that sets a plan's limits and the modules it includes. */
export default function PlanModulesFields({ limits, modules, onLimitChange, onModulesChange }: Props) {
  const allOn = LIVE_MODULE_KEYS.every((key) => modules.includes(key));

  return (
    <div className="grid gap-5">
      <fieldset>
        <legend className="mb-1 text-sm font-semibold">Limits</legend>
        <p className="mb-2 text-xs text-muted-foreground">
          Property, unit and tenant management are part of every plan. Leave a limit empty for no limit.
        </p>
        <div className="grid grid-cols-3 gap-3">
          {PLAN_LIMITS.map(({ key, label, hint }) => (
            <div key={key} className="grid content-start gap-1.5">
              <Label htmlFor={key}>{label}</Label>
              <Input
                id={key}
                type="number"
                min={1}
                step={1}
                inputMode="numeric"
                placeholder="No limit"
                aria-describedby={`${key}-hint`}
                value={limits[key]}
                onChange={(e) => onLimitChange(key, e.target.value)}
              />
              <p id={`${key}-hint`} className="text-xs text-muted-foreground">{hint}</p>
            </div>
          ))}
        </div>
      </fieldset>

      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">Modules in this plan</p>
          <p className="text-xs text-muted-foreground">Owners on this plan can&apos;t use a module that is off.</p>
        </div>
        <Button type="button" size="sm" variant="outline" onClick={() => onModulesChange(allOn ? [] : LIVE_MODULE_KEYS)}>
          {allOn ? "Turn all off" : "Turn all on"}
        </Button>
      </div>

      {PLAN_MODULE_GROUPS.map((group) => (
        <fieldset key={group}>
          <legend className="mb-2 text-sm font-medium text-muted-foreground">{group}</legend>
          <div className="divide-y divide-border rounded-xl border border-border">
            {PLAN_MODULES.filter((m) => m.group === group).map(({ key, label, live }) => (
              <label
                key={key}
                className={`flex min-h-11 items-center justify-between gap-3 px-4 py-2 text-sm ${live ? "cursor-pointer" : "text-muted-foreground"}`}
              >
                <span className="flex items-center gap-2">
                  {label}
                  {!live && <Badge>Soon</Badge>}
                </span>
                <Switch
                  aria-label={group.endsWith("reminder") ? `${group}: ${label}` : label}
                  checked={live && modules.includes(key)}
                  onCheckedChange={(on) => onModulesChange(on ? [...modules, key] : modules.filter((k) => k !== key))}
                  disabled={!live}
                />
              </label>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  );
}
