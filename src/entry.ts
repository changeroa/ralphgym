const query = new URLSearchParams(location.search);
if (query.has("classic")) void import("./main");
else if (query.get("v") === "11") void import("./v11/app");
else void import("./v7/app");
