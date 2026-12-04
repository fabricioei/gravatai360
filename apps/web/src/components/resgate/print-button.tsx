"use client";
import { Printer } from "lucide-react";
import { Button } from "@g360/ui";

export function PrintButton() {
  return (
    <Button type="button" onClick={() => window.print()} className="no-print">
      <Printer aria-hidden="true" /> Salvar em PDF ou imprimir
    </Button>
  );
}
