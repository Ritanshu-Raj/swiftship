const schema = `
create table orders(id text primary key,carrier,tier,due,rate,value,state,raw);
create table events(id text primary key,oid,status,time,raw);
create table bills(id text primary key,oid,time,amount,raw);
create table quarantine(source,raw,reason,first_seen text,primary key(source,raw));
create table audit(ref,action,at,detail);
create index event_order on events(oid,time,id);
create index invoice_order on bills(oid,time,id);
create index audit_ref on audit(ref,action);
create table repaired(source, original, primary key(source,original));
create table receipts(code text primary key collate nocase, ref text, cents integer check(cents>0), posted text);
create index receipt_case on receipts(ref);
create table claims(id text primary key,oid,requested);
insert into claims values ('CL-71','SS-1070',90000),('CL-72','SS-1060',85000),('CL-73','SS-9000',17500);
create table if not exists assignments(ref text primary key, owner text);
create table if not exists approvals(
 ref text primary key, oid text, invoice text, risk integer, reason text,
 rate integer, first_bill text, approved_at text);
create view timeline as select *,row_number() over(partition by oid order by time desc,id desc) pos,
min(case when status='Delivered' then time end) over(partition by oid) delivered from events;
create view ledger as select *,row_number() over(partition by oid order by time,id) seq from bills;
create view scan_conflicts as
select t.*,case
 when o.id is null then 'Unmatched scan'
 when o.state='Cancelled' then 'Scan on cancelled order'
 when t.status='Delivered' and exists(select 1 from events x where x.oid=t.oid and x.status='Delivered' and (x.time<t.time or (x.time=t.time and x.id<t.id))) then 'Repeated delivery'
 when t.time>t.delivered then 'Movement after delivery'
 when t.status!='Delivered' and t.time=t.delivered then 'Movement at delivery time'
 when t.status='PickedUp' and exists(select 1 from events x where x.oid=t.oid and x.status in ('InTransit','OutForDelivery') and x.time<=t.time) then 'Pickup after dispatch'
 when t.status='InTransit' and exists(select 1 from events x where x.oid=t.oid and x.status='OutForDelivery' and x.time<t.time) then 'Transit after final dispatch'
 when t.status='InTransit' and exists(select 1 from events x where x.oid=t.oid and x.status='OutForDelivery' and x.time=t.time) then 'Conflicting dispatch scans'
 end issue from timeline t left join orders o on o.id=t.oid;
create view problems as
select o.id oid,'SLA breach' kind,(value*(case tier when 'Enterprise' then 10 else 5 end)+50)/100 risk,
case when delivered is null then 'Still open past deadline' else 'Delivered late' end reason,o.id item
from orders o left join timeline on oid=o.id and pos=1 where state='Open' and coalesce(delivered,'2026-12-01T00:00:00Z')>due
union all
select o.id,'Orphan or conflict',0,'No tracking records', 'missing:'||o.id from orders o where state='Open' and not exists(select 1 from events where oid=o.id)
union all
select o.id,'Stalled shipment',2500,'No scan for over 48 hours',t.id from orders o join timeline t on o.id=t.oid and pos=1 where state='Open' and delivered is null and time<'2026-11-29T00:00:00Z'
union all
select b.oid,case when o.id is null then 'Orphan or conflict' else 'Billing overcharge' end,
case when o.id is null or state='Cancelled' or seq>1 then amount else amount-rate end,
case when o.id is null then 'Unmatched invoice' when state='Cancelled' then 'Cancelled shipment' when seq>1 then 'Second bill for one shipment' else 'Above contract' end,b.id
from ledger b left join orders o on o.id=b.oid where o.id is null or state='Cancelled' or seq>1 or amount>rate+100
union all
select oid,'Orphan or conflict',0,issue,id from scan_conflicts where issue is not null;
create view cases as select p.*,coalesce(carrier,'Unknown') carrier,coalesce(tier,'Unknown') tier,
kind||':'||case when reason='Unmatched scan' or (kind='Orphan or conflict' and reason not in ('Unmatched invoice','No tracking records')) then 'scan:' else '' end||item ref from problems p left join orders o on oid=o.id;
create view balances as select *, max(0,risk-paid) outstanding from (
select c.*,coalesce((select sum(cents) from receipts where ref=c.ref),0) paid,
exists(select 1 from approvals a join orders o on o.id=a.oid
 where a.ref=c.ref and a.invoice=c.item and a.risk=c.risk and a.reason=c.reason
 and a.rate=o.rate and a.first_bill=(select id from bills where oid=c.oid order by time,id limit 1)) approved
from cases c where kind='Billing overcharge');
create view workflow as select c.*,a.owner,b.outstanding,
case when b.outstanding=0 then 'Credit confirmed'
when b.outstanding>0 and not b.approved and exists(
 select 1 from audit a where a.ref=c.ref and a.action='Approve Dispute') then 'Review required'
when b.outstanding>0 and last.action in ('Credit confirmed','Mark Resolved') then 'Balance due'
else coalesce(last.action,'Open') end state
from cases c left join assignments a using(ref) left join balances b using(ref)
left join audit last on last.rowid=(select max(rowid) from audit where ref=c.ref and action!='Save note');
-- Keep the durable audit history separate from current authority to post credits.
create trigger approve_invoice after insert on audit when new.action='Approve Dispute'
begin
 insert or replace into approvals
 select c.ref,c.oid,c.item,c.risk,c.reason,o.rate,
 (select id from bills where oid=c.oid order by time,id limit 1),new.at
 from cases c join orders o on o.id=c.oid
 where c.ref=new.ref and c.kind='Billing overcharge';
end;
create trigger review_invoice after insert on bills
when exists(select 1 from approvals where oid=new.oid)
begin
 insert into audit
 select ref,'Evidence changed',strftime('%Y-%m-%dT%H:%M:%fZ','now'),
 'New first invoice '||new.id||'. Previous approval withdrawn. Review before posting further credits.'
 from approvals where oid=new.oid and first_bill<>new.id
 and new.id=(select id from bills where oid=new.oid order by time,id limit 1);
 delete from approvals where oid=new.oid and first_bill<>new.id
 and new.id=(select id from bills where oid=new.oid order by time,id limit 1);
end;
create view recovery as select coalesce(sum(risk),0) gross,coalesce(sum(outstanding),0) remaining,
coalesce(sum(outstanding) filter(where approved),0) pending,
coalesce((select sum(cents) from receipts),0) recovered,
round(100.0*coalesce((select sum(cents) from receipts),0)/nullif(sum(risk),0),1) pct from balances;
create view refunds as select q.*,o.carrier,c.risk allowance,
case when o.id is null then 'Find order' when c.risk is null then 'Check eligibility' when q.requested>c.risk then 'Above allowance' else 'Within allowance' end decision
from claims q left join orders o on o.id=q.oid left join cases c on q.oid=c.oid and c.kind='SLA breach';

`;

function upgradeViews() {
  const version = single("pragma user_version").user_version;
  if (version === 2) return;
  check(version === 0 || version === 1, "Unsupported database version");
  transaction(() => {
    db.run("drop trigger if exists approve_invoice; drop trigger if exists review_invoice");
    if (!rows("pragma table_info(quarantine)").some(c => c.name === "first_seen"))
      db.run("alter table quarantine add column first_seen text");
    // Preserve legacy scan actions when the old reference was unambiguous.
    db.run(
      "update audit set ref='Orphan or conflict:scan:'||substr(ref,length('Orphan or conflict:')+1) where ref in (select ref from cases where kind='Orphan or conflict' and reason!='Unmatched invoice' and ref not like 'Orphan or conflict:scan:%' and ref not like 'Orphan or conflict:missing:%' group by ref having count(*)=1) and ref not in (select ref from cases where reason='Unmatched invoice')",
    );
    for (const name of [
      "workflow",
      "refunds",
      "recovery",
      "balances",
      "cases",
      "problems",
      "scan_conflicts",
      "ledger",
      "timeline",
    ])
      db.run("drop view if exists " + name);
    db.run(
      schema.slice(schema.indexOf("create table if not exists assignments")),
    );
    db.run("pragma user_version=2");
  });
}
