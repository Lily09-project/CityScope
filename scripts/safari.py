"""Smoke test the production build using Safari on an ephemeral macOS runner."""
import functools
import http.server
import threading
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.common.exceptions import StaleElementReferenceException
from selenium.webdriver.support.ui import WebDriverWait

handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory="dist")
with http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        with webdriver.Safari() as browser:
            print("Safari", browser.capabilities.get("browserVersion"), flush=True)
            wait = WebDriverWait(browser, 45, ignored_exceptions=(StaleElementReferenceException,))
            def find(selector):
                return wait.until(lambda b: b.find_element(By.CSS_SELECTOR, selector))

            def click(selector):
                target = find(selector)
                browser.execute_script("arguments[0].scrollIntoView({block:'center'})", target)
                target.click()

            base = f"http://127.0.0.1:{server.server_port}/"
            def button(name):
                target = wait.until(lambda b: b.find_element(By.XPATH, f"//button[normalize-space(.)='{name}']"))
                browser.execute_script("arguments[0].scrollIntoView({block:'center'})", target)
                target.click()

            browser.get(base + "#/commute")
            wait.until(lambda b: find(".tripDetail strong").text == "34 分 7 秒")
            for minutes, count in [(15,13),(30,100),(45,262),(60,369)]:
                button(f"{minutes} 分")
                wait.until(lambda b: find("#cellCount").text.startswith(str(count)+" "))
            button("跨河步行")
            wait.until(lambda b: "5551 m" in find(".tripDetail").text)
            browser.get(base + "#/living")
            button("載入雙地範例")
            wait.until(lambda b: "24,100" in find(".costs").text)
            wait.until(lambda b: "PM2.5" in find(".living").text)
            find(".parking article")
            find("[aria-label='環境音量'] article")
            browser.get(base + "#/recommend")
            button("確認選址")
            find(".recGrid rect")
            browser.get(base + "#/trends")
            find(".tr-stats")
            button("連江縣")
            wait.until(lambda b: len(b.find_elements(By.CSS_SELECTOR,".tr-map path"))==4)
            print("Selection, trends, environment passed")
            print("Transfer, cells, river walk, housing and PM2.5 passed")
    finally:
        server.shutdown()
