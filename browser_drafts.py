import os, uuid
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(
        executable_path=os.getenv("CHROME"),
        args=["--no-sandbox", "--disable-dev-shm-usage"],
    )
    page = browser.new_page()
    page.set_default_timeout(18000)
    page.on("pageerror", lambda e: print("JS ERROR", e))
    page.on(
        "console", lambda msg: print(msg.text[:160]) if msg.type == "error" else None
    )
    page.goto("http://127.0.0.1:3000",wait_until="domcontentloaded")

    def click(t):
        page.get_by_text(t, exact=True).first.click()

    page.wait_for_selector('.entryBody')
    page.wait_for_timeout(500)
    click("Sign in")
    page.wait_for_selector(".inlineError")
    click("Create account")
    page.fill("[name=name]", "user" + uuid.uuid4().hex[:6])
    page.fill("[name=password]", "password1")
    page.set_viewport_size({"width":1440,"height":960})
    page.get_by_label("Show password").click()
    page.get_by_label("Hide password").click()
    page.get_by_text("Remember me").click()
    click("Register")
    page.wait_for_selector(".cover")
    click('Studio')
    click('New manuscript')
    field=page.locator(".columns form.panel textarea")
    field.fill('private one')
    page.locator('.return').click()
    click('Save and leave')
    click('Recover')
    assert field.input_value()=='private one'
    field.fill('drop this')
    page.locator('.return').click()
    page.get_by_role('dialog').get_by_text('Discard',exact=True).click()
    click('Recover')
    assert field.input_value()=='private one'
    click('Proofread')
    click('Cancel')
    assert not page.evaluate("Object.keys(sessionStorage).some(k=>k.startsWith('consent:'))")
    page.locator('.return').click()
    page.set_viewport_size({"width":390,"height":844})
    page.get_by_label('Toggle theme').click()
    print("Save discard and cancel passed",flush=True)
    click("Profile")
    page.locator(".options").get_by_text("Settings").click()
    page.wait_for_selector("text=Revoke AI permissions")
    page.wait_for_selector(".busy",state="hidden")
    page.locator(".return").click()
    page.wait_for_selector(".options")
    assert page.evaluate("document.body.scrollWidth<=innerWidth")
    page.locator(".options").get_by_text("Sign out").click()
    page.wait_for_selector('.entryBody')
    page.wait_for_timeout(400)
    assert page.evaluate("document.body.scrollWidth<=innerWidth")
    page.screenshot(path="previews/mobile-login.png")
    print("Browser passed")
    browser.close()
