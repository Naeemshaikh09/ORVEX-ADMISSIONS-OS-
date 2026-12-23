BEGIN;
CREATE EXTENSION IF NOT EXISTS btree_gist;
SET LOCAL search_path=admissions,pg_catalog,public;
ALTER TABLE leads DROP CONSTRAINT leads_stage_check;
ALTER TABLE leads ADD CHECK(stage IN ('NEW','CONTACTED','QUALIFIED','DEMO_BOOKED','LOST','DISQUALIFIED')),
 ADD UNIQUE(org_id,id,branch_id,course_id);
CREATE TABLE resources(
 org_id uuid NOT NULL,id uuid PRIMARY KEY DEFAULT gen_random_uuid(),branch_id uuid NOT NULL,
 name text NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 80),kind text NOT NULL DEFAULT 'ROOM' CHECK(kind='ROOM'),
 UNIQUE(org_id,id,branch_id),FOREIGN KEY(org_id,branch_id) REFERENCES branches(org_id,id)
);
CREATE UNIQUE INDEX room_identity ON resources(org_id,branch_id,lower(name));
CREATE TABLE demo_sessions(
 org_id uuid NOT NULL,id uuid PRIMARY KEY DEFAULT gen_random_uuid(),branch_id uuid NOT NULL,
 course_id uuid NOT NULL,resource_id uuid NOT NULL,starts_at timestamptz NOT NULL,ends_at timestamptz NOT NULL,
 capacity integer NOT NULL CHECK(capacity>0),CHECK(starts_at<ends_at),
 status text NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN','CLOSED','CANCELLED','COMPLETED')),
 version integer NOT NULL DEFAULT 1,created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(org_id,id,branch_id,course_id),
 FOREIGN KEY(org_id,course_id,branch_id) REFERENCES courses(org_id,id,branch_id),
 FOREIGN KEY(org_id,resource_id,branch_id) REFERENCES resources(org_id,id,branch_id),
 EXCLUDE USING gist (org_id WITH =,resource_id WITH =,tstzrange(starts_at,ends_at,'[)') WITH &&)
 WHERE(status IN ('OPEN','CLOSED'))
);
CREATE INDEX demo_agenda ON demo_sessions(org_id,starts_at,id);
CREATE TABLE bookings(
 org_id uuid NOT NULL,id uuid PRIMARY KEY DEFAULT gen_random_uuid(),branch_id uuid NOT NULL,course_id uuid NOT NULL,
 lead_id uuid NOT NULL,session_id uuid NOT NULL,status text NOT NULL CHECK(status IN ('HELD','CONFIRMED','EXPIRED','CANCELLED','ATTENDED','NO_SHOW','RESCHEDULED')),
 hold_expires_at timestamptz NOT NULL,booked_at timestamptz,confirmed_by uuid,
 version integer NOT NULL DEFAULT 1,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(org_id,id),
 FOREIGN KEY(org_id,session_id,branch_id,course_id) REFERENCES demo_sessions(org_id,id,branch_id,course_id),
 FOREIGN KEY(org_id,lead_id,branch_id,course_id) REFERENCES leads(org_id,id,branch_id,course_id),
 FOREIGN KEY(org_id,confirmed_by) REFERENCES memberships(org_id,user_id),
 CHECK(status<>'CONFIRMED' OR (confirmed_by IS NOT NULL AND booked_at IS NOT NULL AND booked_at<hold_expires_at))
);
CREATE UNIQUE INDEX one_demo_seat ON bookings(org_id,session_id,lead_id) WHERE status IN ('HELD','CONFIRMED','ATTENDED');
CREATE INDEX demo_occupancy ON bookings(org_id,session_id,status,hold_expires_at);
CREATE TABLE booking_commands(
 org_id uuid NOT NULL,actor_id uuid NOT NULL,command_key uuid NOT NULL,fingerprint text NOT NULL,
 object_id uuid NOT NULL,result_version integer NOT NULL,
 PRIMARY KEY(org_id,actor_id,command_key),FOREIGN KEY(org_id,actor_id) REFERENCES memberships(org_id,user_id)
);
CREATE TABLE booking_reminders(
 org_id uuid NOT NULL,booking_id uuid NOT NULL,due_at timestamptz NOT NULL,
 PRIMARY KEY(org_id,booking_id),FOREIGN KEY(org_id,booking_id) REFERENCES bookings(org_id,id)
);
DO $$
DECLARE rel text;
BEGIN
 FOREACH rel IN ARRAY ARRAY['resources','demo_sessions','bookings','booking_commands','booking_reminders'] LOOP
  EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',rel);
  EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY',rel);
  EXECUTE format($p$CREATE POLICY tenant ON %I TO orvex_app
   USING(org_id=nullif(current_setting('app.org_id',true),'')::uuid)
   WITH CHECK(org_id=nullif(current_setting('app.org_id',true),'')::uuid)$p$,rel);
 END LOOP;
END $$;
GRANT SELECT,INSERT ON resources,demo_sessions,bookings,booking_commands,booking_reminders TO orvex_app;
GRANT UPDATE(version) ON demo_sessions TO orvex_app;
GRANT UPDATE(version,status,updated_at,booked_at,confirmed_by) ON bookings TO orvex_app;
COMMIT;
