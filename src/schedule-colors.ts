export function scheduleBackground(availability: string, colors: string[], split = true): string {
  if (!colors.length) return availability;
  if (!split && colors.length === 1) return colors[0];
  const start = split ? 50 : 0;
  const stops = colors.map((color, index) => {
    const from = start + (100 - start) * index / colors.length;
    const to = start + (100 - start) * (index + 1) / colors.length;
    return `${color} ${from}% ${to}%`;
  });
  return `linear-gradient(to bottom, ${split ? `${availability} 0% 50%, ` : ""}${stops.join(", ")})`;
}

export function groupEditorSlot(
  slot: { status: "green" | "yellow" | "red"; unavailable: string[]; scheduledGroups: { id: string; name: string; color: string; players: string[] }[] },
  group: { id: string; name: string; color: string; players?: string[] },
  assigned: boolean
) {
  const scheduled = slot.scheduledGroups.filter(item => item.id !== group.id);
  if (assigned) scheduled.unshift({ id: group.id, name: group.name, color: group.color, players: group.players ?? slot.scheduledGroups.find(item => item.id === group.id)?.players ?? [] });
  const color = slot.status === "green" ? "#38bd8a" : slot.status === "yellow" ? "#f2c94c" : "var(--personal-unavailable)";
  const availability = slot.unavailable.length ? `Unavailable: ${slot.unavailable.join(", ")}` : "Everyone available";
  const sessions = scheduled.map(item => item.players.length ? `${item.name}: ${item.players.join(", ")}` : item.name).join("; ");
  return { background: scheduleBackground(color, scheduled.map(item => item.color)), label: `${availability}${sessions ? `; Scheduled: ${sessions}` : ""}` };
}
