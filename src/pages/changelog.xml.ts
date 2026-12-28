import { getEntry } from "astro:content";
import type { APIRoute } from "astro";
import { newest, versions } from "../data/data.ts";
import { ADDRESS, FEED } from "../places.ts";
import { escaped } from "../words.ts";

const at = (day: string): string => new Date(day).toISOString();

/** The changelog as a feed (RFC 4287), so that somebody hears of a new version without looking for it. */
export const GET: APIRoute = async () => {
  const entries = await Promise.all(
    versions.map(async ({ id, released_at, adds }) => {
      const { rendered } = (await getEntry("notes", id))!;
      const place = `${ADDRESS}/changelog/#v${id.replaceAll(".", "-")}`;
      return `  <entry>
    <title>Ori ${id}</title>
    <id>${place}</id>
    <link href="${place}"/>
    <updated>${at(released_at)}</updated>
    <summary>${escaped(adds.replaceAll("`", ""))}</summary>
    <content type="html">${escaped(rendered!.html)}</content>
  </entry>
`;
    }),
  );
  const feed = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="en">
  <title>New versions of Ori</title>
  <subtitle>Ori is an experimental project only.</subtitle>
  <id>${ADDRESS}${FEED}</id>
  <link rel="self" href="${ADDRESS}${FEED}"/>
  <link href="${ADDRESS}/changelog/"/>
  <updated>${at(newest.released_at)}</updated>
  <author><name>Ori</name></author>
${entries.join("")}</feed>
`;
  return new Response(feed, { headers: { "Content-Type": "application/atom+xml; charset=utf-8" } });
};
