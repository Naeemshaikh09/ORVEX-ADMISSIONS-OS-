(() => {
	const script = document.currentScript;
	const site = script?.dataset.site;
	if (!site || !/^[a-z0-9-]+$/.test(site)) return;
	const frame = document.createElement("iframe");
	frame.title = "Course enquiry form";
	frame.referrerPolicy = "origin";
	frame.width = "100%";
	frame.height = "750";
	frame.src = new URL(`/embed/${site}`, script.src).href;
	script.after(frame);
})();
