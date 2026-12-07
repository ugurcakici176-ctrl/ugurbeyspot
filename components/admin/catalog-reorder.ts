"use client";

import { useState, type DragEvent } from "react";

/** Diziden bir öğeyi alıp başka bir konuma taşır (yeni dizi döner). */
export function reorder<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const next = [...list];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

/**
 * Kartları masaüstünde sürükle-bırak ile sıralama (HTML5 DnD).
 * Dokunmatik ekranlarda yukarı/aşağı düğmeleri kullanılır.
 */
export function useDragReorder(onMove: (from: number, to: number) => void, enabled: boolean) {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);

  function itemProps(index: number) {
    if (!enabled) return {};
    return {
      draggable: true,
      onDragStart: (event: DragEvent<HTMLElement>) => {
        // Kart içindeki form öğelerinden başlayan sürüklemeyi yok say.
        const target = event.target as HTMLElement;
        if (target.closest?.("input, select, textarea")) {
          event.preventDefault();
          return;
        }
        setDragIndex(index);
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", String(index));
      },
      onDragOver: (event: DragEvent<HTMLElement>) => {
        if (dragIndex === null) return;
        event.preventDefault();
        if (overIndex !== index) setOverIndex(index);
      },
      onDrop: (event: DragEvent<HTMLElement>) => {
        if (dragIndex === null) return;
        event.preventDefault();
        if (dragIndex !== index) onMove(dragIndex, index);
        setDragIndex(null);
        setOverIndex(null);
      },
      onDragEnd: () => {
        setDragIndex(null);
        setOverIndex(null);
      },
    };
  }

  return { dragIndex, overIndex, itemProps };
}
