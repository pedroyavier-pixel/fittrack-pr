// Optional local regression test. No external database or credentials.
const { PGlite } = require("@electric-sql/pglite"),
  fs = require("fs");
(async () => {
  const p = new PGlite();
  await p.exec(`create role authenticated;create role anon;create role service_role bypassrls;
 create schema auth;create schema storage;create schema cron;
 grant usage on schema auth,storage to authenticated,anon;
 create table auth.users(id uuid primary key,aud text,role text,email text);
 create function auth.uid() returns uuid language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claim.sub',true),''),nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid$$;
 create table storage.buckets(id text primary key,name text, public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create function storage.foldername(text) returns text[] language sql as $$select string_to_array($1,'/')$$;
 create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text);alter table storage.objects enable row level security;grant all on storage.objects to authenticated;
 create table cron.job(jobid bigint,jobname text,schedule text);insert into cron.job values(6,'fittrack-workout-push','0 0,21 * * *');
 create function cron.alter_job(j bigint,schedule text) returns void language sql as $$update cron.job set schedule=$2 where jobid=$1$$;`);
  for (const file of [
    ...fs
      .readdirSync("supabase/migrations")
      .filter((f) => f.endsWith(".sql"))
      .sort()
      .map((f) => "supabase/migrations/" + f),
    ...fs
      .readdirSync("supabase/tests")
      .filter((f) => f.endsWith(".sql"))
      .map((f) => "supabase/tests/" + f),
  ]) {
    let sql = fs.readFileSync(file, "utf8");
    if (file.includes("_web_push"))
      sql = sql
        .replace(/create extension .*;/g, "")
        .split("select cron.schedule")[0];
    try {
      const r = await p.exec(sql);
      console.log(file, "PASS", r.at(-1).rows?.[0]?.result || "");
    } catch (e) {
      console.error(
        file,
        e.message,
        e.detail,
        e.where,
        e.position,
        sql.slice(e.position - 90, Number(e.position) + 70),
      );
      process.exitCode = 1;
      break;
    }
  }
  await p.close();
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
