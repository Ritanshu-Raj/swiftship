function seed() {
  const orders = [],
    events = [],
    bills = [];
  let state = 20261130;
  const pick = (n) => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return Math.floor((state / 4294967296) * n);
  };
  const late = new Set([5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70]);
  for (let i = 1; i <= 72; i++) {
    const id = "SS-" + (1000 + i),
      day = [60, 66, 70].includes(i) ? 1 + (i % 24) : 1 + pick(27),
      dd = (n) => String(n).padStart(2, "0"),
      date = (n) => "2026-11-" + dd(n),
      rate =
        i === 1 || i % 17 === 0 || i % 19 === 0 ? 200 + i * 5 : 145 + pick(370);
    const delayed = late.has(i),
      stalled = i % 11 === 0;
    const customer = [
      "Cedar Medical",
      "Westline Auto",
      "Pine Retail",
      "Meridian Tools",
      "Vale Foods",
      "Harbor Textiles",
    ][pick(6)];
    const weekend = [0, 6].includes(new Date(date(day)).getUTCDay());
    orders.push({
      id,
      customer,
      carrier:
        i === 1
          ? "Beacon"
          : i === 68
            ? "Cobalt"
            : ["Atlas", "Atlas", "Beacon", "Cobalt", "Beacon"][pick(5)],
      tier: (delayed || stalled || i === 68 ? i % 2 : pick(2))
        ? "Standard"
        : "Enterprise",
      due: i % 2 ? date(day) : dd(day) + "/11/2026",
      rate: "$" + rate + ".00",
      value: [60, 66, 70].includes(i) ? 2000 + i * 100 : 1250 + pick(6150),
      state: i % 19 ? "Open" : "Cancelled",
    });
    const event = (status, d, h) =>
      events.push({
        id: id + "-" + status,
        order: id,
        status,
        ...(status === "InTransit" &&
        (delayed || stalled) &&
        ![60, 66, 70].includes(i)
          ? {
              incident: weekend
                ? "Weekend receiving slot unavailable. Awaiting a new appointment."
                : stalled
                  ? "Awaiting transfer confirmation from the regional hub."
                  : "Cross-dock congestion pushed dispatch to the next route.",
            }
          : {}),
        ...(status === "InTransit" && [60, 66, 70].includes(i)
          ? {
              incident: {
                60: "Truck breakdown. Replacement vehicle booked for the next day.",
                66: "Freight held at the hub for a missing address confirmation.",
                70: "The shipment missed the final depot departure.",
              }[i],
            }
          : {}),
        time: date(d) + "T" + h + ":" + dd(pick(60)) + ":00Z",
      });
    if (i % 19) {
      event("InTransit", day, "11");
      event("PickedUp", day, "08");
      if (i % 11) {
        event("OutForDelivery", day + Number(delayed), "14");
        event("Delivered", day + Number(delayed), "18");
      }
      if (i === 7) event("Delayed", day + 1, "20");
    }
    const bill = {
      id: [1, 6, 19, 68].includes(i)
        ? "INV-" + i
        : "INV-26" + dd(day) + "-" + (81000 + i * 37),
      order: id,
      time: date(day + 2) + "T09:00:00Z",
      amount:
        i === 1
          ? "EUR 190.00"
          : i % 6 === 0
            ? rate + (i === 6 ? 125 : 55 + pick(160)) + " USD"
            : i % 8 === 0
              ? "EUR " + (rate / 1.1).toFixed(2)
              : i % 3
                ? "$" + rate + ".00"
                : rate + " USD",
    };
    bills.push(bill);
    if (i % 17 === 0)
      bills.push({
        ...bill,
        id: "COPY-" + i,
        time: date(day + 2) + "T10:00:00Z",
      });
  }
  orders.push(orders[0], { ...orders[2], id: "SS-2000", carrier: "" });
  events.push(
    events[0],
    { ...events[1], id: "EV-X", order: "SS-9000" },
    { ...events[1], id: "EV-BAD", time: "2026-11-31T10:00:00Z" },
  );
  bills.push(
    bills[0],
    { ...bills[3], id: "INV-X", order: "SS-9000" },
    { ...bills[4], id: "INV-BAD", amount: "??" },
  );
  return { orders, events, bills };
}
function dirty(n) {
  let id = "TEST-" + n,
    { carrier, ...rest } = seed().orders[0];
  return {
    orders: [{ ...rest, id, carrier_name: carrier }],
    events: [0, 1].map(() => ({
      id: "WEB-" + n,
      order: id,
      status: "InTransit",
      time: "2026-11-20T10:00:00Z",
    })).concat({ id: "WAIT-SCAN-" + n, order: "WAIT-" + n,
      status: "Delivered", time: "2026-11-12T10:00:00Z" }),
    bills: [
      { id: "WAIT-BILL-" + n, order: "WAIT-" + n,
        amount: rest.rate, time: "2026-11-13T10:00:00Z" },
      {
        id: "B-" + n,
        order: id,
        time: "2026-11-21T10:00:00Z",
        amount: "USD 450.00",
      },
      { id: "BAD-" + n, order: id, amount: "$?", time: "2026-11-21T11:00:00Z" },
    ],
  };
}
