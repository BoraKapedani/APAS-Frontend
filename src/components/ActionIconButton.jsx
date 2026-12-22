import React from "react";
import { Pencil, Trash2, Plus, UserX, UserCheck } from "lucide-react";

const ICONS = {
  edit: Pencil,
  delete: Trash2,
  add: Plus,
  deactivate: UserX,
  activate: UserCheck
};

export default function ActionIconButton({
  variant = "edit",
  label,
  onClick,
  disabled = false,
  className = "",
  type = "button"
}) {
  const Icon = ICONS[variant] || Pencil;

  return (
    <button
      type={type}
      className={`icon-action-button icon-action-button--${variant} ${className}`.trim()}
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
    >
      <Icon size={16} strokeWidth={2.1} aria-hidden="true" />
    </button>
  );
}
