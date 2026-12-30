const schema = `
create table orders(id text primary key,carrier,tier,due,rate,value,state,raw);
create table events(id text primary key,oid,status,time,raw);
create table bills(id text primary key,oid,time,amount,raw);
create table quarantine(source,raw,reason,primary key(source,raw));
create table audit(ref,action,at,detail);
create view timeline as select *,row_number() over(partition by oid order by time desc,id desc) pos,
min(case when status='Delivered' then time end) over(partition by oid) delivered from events;
create view ledger as select *,row_number() over(partition by oid order by time,id) seq from bills;
create view problems as
select o.id oid,'SLA breach' kind,value*(case tier when 'Enterprise' then 10 else 5 end)/100 risk,
case when delivered is null then 'Still open past deadline' else 'Delivered late' end reason,o.id item
from orders o left join timeline on oid=o.id and pos=1 where state='Open' and coalesce(delivered,'2026-12-01T00:00:00Z')>due
union all
select o.id,'Stalled shipment',2500,'No scan for over 48 hours',t.id from orders o join timeline t on o.id=t.oid and pos=1 where state='Open' and delivered is null and time<'2026-11-29T00:00:00Z'
union all
select b.oid,case when o.id is null then 'Orphan or conflict' else 'Billing overcharge' end,
case when o.id is null or state='Cancelled' or seq>1 then amount else amount-rate end,
case when o.id is null then 'Unmatched invoice' when state='Cancelled' then 'Cancelled shipment' when seq>1 then 'Second bill for one shipment' else 'Above contract' end,b.id
from ledger b left join orders o on o.id=b.oid where o.id is null or state='Cancelled' or seq>1 or amount>rate+100
union all
select t.oid,'Orphan or conflict',0,case when o.id is null then 'Unmatched scan' when state='Cancelled' then 'Scan after cancellation' else 'Movement after delivery' end,t.id
from timeline t left join orders o on o.id=t.oid where o.id is null or state='Cancelled' or (time>delivered and status!='Delivered');
create view cases as select p.*,coalesce(carrier,'Unknown') carrier,coalesce(tier,'Unknown') tier,
kind||':'||item ref from problems p left join orders o on oid=o.id;
`;
