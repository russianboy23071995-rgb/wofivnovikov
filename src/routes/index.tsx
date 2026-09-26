import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Wohnflächenberechnung nach WoFlV – Aufträge" },
      {
        name: "description",
        content: "Aufträge für Wohn- und Nutzflächenberechnungen nach WoFlV verwalten und als PDF ausgeben.",
      },
      { property: "og:title", content: "Wohnflächenberechnung nach WoFlV – Aufträge" },
      {
        property: "og:description",
        content: "Archicad-Excel hochladen, Räume zuordnen, Aufträge speichern und PDF erzeugen.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  beforeLoad: () => {
    throw redirect({ to: "/dashboard" });
  },
});
