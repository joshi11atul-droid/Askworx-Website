-- Archive stage: leads that saw the demo but asked us to come back later.
alter table public.crm_leads drop constraint if exists crm_leads_stage_check;
alter table public.crm_leads add constraint crm_leads_stage_check
  check (stage in ('Leads','Demo','Prospect','Follow-up','Won','Lost','Archive'));
