import { useTranslation } from "react-i18next";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";

/**
 * THOR(p2-30): the project row's "+" as one item of its "⋮" menu.
 *
 * The pad reaches a row's actions through that row's menu, and the cross no longer walks sideways
 * onto the "+" and the "⋮" themselves — so the "+"'s press has to be in the menu too. It is the
 * same press, not a second implementation: the list hands over the callback its "+" runs.
 */
export function ConsoleProjectNewWorkspaceMenuItem({
  onSelect,
  testID,
}: {
  onSelect: () => void;
  testID: string;
}) {
  const { t } = useTranslation();
  return (
    <DropdownMenuItem onSelect={onSelect} testID={testID}>
      {t("sidebar.workspace.actions.newWorkspace")}
    </DropdownMenuItem>
  );
}
