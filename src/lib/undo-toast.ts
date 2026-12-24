import { toast } from "sonner";

export const UNDO_MS = 5000;

/** "Removido" with a "Desfazer" button. `restore` must put the deleted row back in the database. */
export function toastRemoved(message: string, restore: () => Promise<void>): void {
  toast.success(message, {
    duration: UNDO_MS,
    action: {
      label: "Desfazer",
      onClick: () => {
        restore().then(
          () => toast.success("Restaurado"),
          () => toast.error("Não foi possível desfazer. Tente salvar de novo."),
        );
      },
    },
  });
}
