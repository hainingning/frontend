import { Checkbox } from "@workspace/ui/components/checkbox";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select";
import { Switch } from "@workspace/ui/components/switch";
import { useTranslation } from "react-i18next";
import { useNode } from "@/stores/node";
import { useServer } from "@/stores/server";

const GB = 1024 ** 3;
const initial: API.BackupRule = {
  enabled: false,
  label: "Azure",
  server_id: 0,
  node_ids: [],
  limit_bytes: 2 * GB,
  version: 0,
};

export function BackupRuleField({
  value = initial,
  onChange,
}: Readonly<{
  value?: API.BackupRule;
  onChange: (rule: API.BackupRule) => void;
}>) {
  const { t } = useTranslation("product");
  const { servers } = useServer();
  const { nodes } = useNode();
  const choices = nodes.filter((n) => n.server_id === value.server_id);
  const update = (change: Partial<API.BackupRule>) =>
    onChange({ ...value, ...change });
  return (
    <div className="space-y-4 rounded-lg border p-4">
      <Label className="flex items-center justify-between">
        {t("backup.title")}
        <Switch
          checked={value.enabled}
          onCheckedChange={(enabled) => update({ enabled })}
        />
      </Label>
      {value.enabled && (
        <>
          <p className="text-muted-foreground text-sm">{t("backup.help")}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Label className="grid gap-2">
              {t("backup.label")}
              <Input
                maxLength={32}
                onChange={(event) => update({ label: event.target.value })}
                value={value.label}
              />
            </Label>
            <Label className="grid gap-2">
              {t("backup.limit")}
              <Input
                min="0.01"
                onChange={(event) =>
                  update({
                    limit_bytes: Math.round(Number(event.target.value) * GB),
                  })
                }
                step="any"
                type="number"
                value={Number((value.limit_bytes / GB).toFixed(8)) || ""}
              />
            </Label>
          </div>
          <Select
            onValueChange={(id) => {
              if (id && Number(id) !== value.server_id)
                update({ server_id: Number(id), node_ids: [] });
            }}
            value={value.server_id ? String(value.server_id) : ""}
          >
            <SelectTrigger aria-label={t("backup.server")} className="w-full">
              <SelectValue placeholder={t("backup.server")} />
            </SelectTrigger>
            <SelectContent>
              {servers.map((s) => (
                <SelectItem key={s.id} value={String(s.id)}>
                  {s.name} (#{s.id})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {value.server_id > 0 && (
            <div className="space-y-3">
              {choices.length === 0 && (
                <p className="text-muted-foreground text-sm">
                  {t("backup.empty")}
                </p>
              )}
              {choices.map((n) => (
                <Label className="flex items-center gap-2" key={n.id}>
                  <Checkbox
                    checked={value.node_ids.includes(n.id)}
                    disabled={!(n.enabled || value.node_ids.includes(n.id))}
                    onCheckedChange={(checked) =>
                      update({
                        node_ids: checked
                          ? [...value.node_ids, n.id]
                          : value.node_ids.filter((id) => id !== n.id),
                      })
                    }
                  />
                  {n.name} · {n.protocol} {!n.enabled && t("backup.disabled")}
                </Label>
              ))}
              {value.node_ids
                .filter((id) => !choices.some((n) => n.id === id))
                .map((id) => (
                  <Label className="flex items-center gap-2" key={id}>
                    <Checkbox
                      checked
                      onCheckedChange={() =>
                        update({
                          node_ids: value.node_ids.filter(
                            (other) => other !== id
                          ),
                        })
                      }
                    />
                    #{id} · {t("backup.disabled")}
                  </Label>
                ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
