const form = document.querySelector("form");
const { course, age, contact, consent } = form.elements;
const message = document.querySelector("#status");
const withdraw = document.querySelector("#withdraw");
const rights = document.querySelector("#rights");
const replies = document.querySelector("#replies");
const thread = document.querySelector("#thread");
let timer;
async function refresh() {
	clearTimeout(timer);
	try {
		const response = await fetch("/api/v1/public/widget/messages", {
			credentials: "omit",
			cache: "no-store",
			headers: { Authorization: token },
		});
		if (replies.hidden) return;
		if (response.status === 401) {
			thread.textContent = "Session expired.";
			return;
		}
		if (!response.ok) throw Error();
		const entries = await response.json();
		if (replies.hidden) return;
		const messages = entries.map((e) => {
			const item = document.createElement("p");
			const label = document.createElement("b");
			label.textContent = e.author + ": ";
			const text = document.createElement("span");
			text.textContent = e.text;
			item.append(label, text);
			return item;
		});
		if (!messages.length) thread.textContent = "No replies available.";
		else if (thread.textContent !== messages.map((m) => m.textContent).join(""))
			thread.replaceChildren(...messages);
	} catch {
		thread.textContent = "Unable to check replies. Please retry.";
	}
	if (!replies.hidden) timer = setTimeout(refresh, 10000);
}
document.querySelector("#refresh").onclick = refresh;
let token;
async function post(action, body) {
	const res = await fetch("/api/v1/public/widget/" + action, {
		method: "POST",
		credentials: "omit",
		headers: {
			"Content-Type": "application/json",
			...(token ? { Authorization: token } : {}),
		},
		body: JSON.stringify(body),
	});
	if (!res.ok) {
		if (res.status === 409) {
			withdraw.hidden = false;
			rights.hidden = false;
			form.hidden = true;
		}
		throw Error((await res.json()).title);
	}
	return res.status === 204 ? null : res.json();
}
function fail(error) {
	message.textContent = error.message || "Try again.";
}
const bootstrap = document.querySelector('meta[name="widget-ticket"]');
bootstrap.remove();
post("sessions", { ticket: bootstrap.content })
	.then((result) => {
		token = result.token;
		if (!result.courses.length) {
			message.textContent =
				"No courses are currently published. Please check with staff.";
			return;
		}
		for (const item of result.courses)
			course.add(new Option(item.name, item.id));
		course.onchange = () => {
			const item = result.courses[course.selectedIndex];
			const price = new Intl.NumberFormat("en-IN", {
				style: "currency",
				currency: "INR",
			}).format(Number(item.price) / 100);
			document.querySelector("#price").textContent =
				item.name + " · " + price + " · " + item.terms;
		};
		course.onchange();
		form.hidden = false;
		message.textContent = "";
	})
	.catch(fail);
age.onchange = () => {
	document.querySelector("#details").hidden = age.value !== "adult";
	document.querySelector("#refer").hidden = age.value !== "other";
	contact.value = "";
	consent.checked = false;
};
form.onsubmit = async (event) => {
	event.preventDefault();
	if (age.value !== "adult" || !consent.checked) return;
	const button = form.querySelector("button");
	button.disabled = true;
	try {
		await post("enquiries", {
			adult: true,
			consent: true,
			notice: "web-demo-v1",
			contact: contact.value,
			course: course.value,
		});
		form.reset();
		form.hidden = true;
		replies.hidden = false;
		refresh();
		withdraw.hidden = false;
		rights.hidden = false;
		message.textContent =
			"Enquiry received for staff review. No external messages will be sent.";
	} catch (error) {
		fail(error);
	} finally {
		button.disabled = false;
	}
};
function stopChat() {
	clearTimeout(timer);
	replies.hidden = true;
	thread.replaceChildren();
	withdraw.hidden = true;
	message.textContent =
		"Web permission withdrawn. Your enquiry record remains with staff.";
}
let attempt;
document.querySelector("#chat").onsubmit = async (event) => {
	event.preventDefault();
	const input = event.currentTarget.elements.text;
	const button = event.currentTarget.querySelector("button");
	if (!input.value.trim() || button.disabled) return;
	if (attempt?.text !== input.value)
		attempt = { text: input.value, commandId: crypto.randomUUID() };
	input.disabled = true;
	button.disabled = true;
	try {
		const result = await post("messages", attempt);
		input.value = "";
		attempt = undefined;
		if (result.withdrawn) stopChat();
		else await refresh();
	} catch (error) {
		fail(error);
	} finally {
		input.disabled = false;
		button.disabled = false;
	}
};
withdraw.onclick = async () => {
	try {
		await post("withdraw", {});
		stopChat();
	} catch (error) {
		fail(error);
	}
};
document.querySelector("#request").onclick = async (event) => {
	const button = event.currentTarget;
	const receipt = document.querySelector("#receipt");
	button.disabled = true;
	try {
		await post("privacy-requests", {
			kind: document.querySelector("#kind").value,
		});
		receipt.textContent = "Request recorded. Identity verification is pending.";
	} catch (error) {
		receipt.textContent = error.message;
	} finally {
		button.disabled = false;
	}
};
