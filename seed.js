function seed() {
  const orders = [],
    events = [],
    bills = [];
  for (let i = 1; i <= 72; i++) {
    const id = "SS-" + (1000 + i),
      day = 1 + (i % 24),
      dd = (n) => String(n).padStart(2, "0"),
      date = (n) => "2026-11-" + dd(n),
      rate = 200 + i * 5;
    orders.push({
      id,
      carrier: ["Atlas", "Beacon", "Cobalt"][i % 3],
      tier: i % 2 ? "Standard" : "Enterprise",
      due: i % 2 ? date(day) : dd(day) + "/11/2026",
      rate: "$" + rate + ".00",
      value: 2000 + i * 100,
      state: i % 19 ? "Open" : "Cancelled",
    });
    const event = (status, d, h) =>
      events.push({
        id: id + "-" + status,
        order: id,
        status,
        ...(status === "InTransit" && [60, 66, 70].includes(i)
          ? {
              incident: {
                60: "Truck breakdown. Replacement vehicle booked for the next day.",
                66: "Freight held at the hub for a missing address confirmation.",
                70: "The shipment missed the final depot departure.",
              }[i],
            }
          : {}),
        time: date(d) + "T" + h + ":00:00Z",
      });
    if (i % 19) {
      event("InTransit", day, "11");
      event("PickedUp", day, "08");
      if (i % 11) {
        event("OutForDelivery", day + Number(i % 5 === 0), "14");
        event("Delivered", day + Number(i % 5 === 0), "18");
      }
      if (i === 7) event("Delayed", day + 1, "20");
    }
    const bill = {
      id: "INV-" + i,
      order: id,
      time: date(day + 2) + "T09:00:00Z",
      amount: i === 1 ? "EUR 190.00" : rate + (i % 6 === 0 ? 125 : 0) + " USD",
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
    })),
    bills: [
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
