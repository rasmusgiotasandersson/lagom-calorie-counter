# Install Lagom Calorie Counter

**The easier way:** [open an issue](https://github.com/rasmusgiotasandersson/simple-calorie-counter/issues/new) and ask for access to the beta; you get an install link and a key, and can skip this whole guide. The rest of this page is for building and running it yourself.

There is no app-store release yet, so for now you run Lagom from its source code on your computer and open it on your phone through a free app called Expo Go. It takes about twenty minutes the first time. (If you would rather not do it yourself, open an AI agent such as Claude Code or Codex in the downloaded folder and ask it to follow this guide for you.)

## 1. Install Node.js and pnpm

1. Go to [nodejs.org](https://nodejs.org), download the version marked **LTS** and run the installer, accepting the defaults.
2. Open a terminal. On a Mac: press Cmd+Space, type *Terminal*, press Enter. On Windows: press the Windows key, type *PowerShell*, press Enter.
3. Run: 

```bash
npm install -g pnpm
```

## 2. Download Lagom

Open [github.com/rasmusgiotasandersson/simple-calorie-counter](https://github.com/rasmusgiotasandersson/simple-calorie-counter), choose the green **Code** button, then **Download ZIP**, and unzip it. You get a folder called `simple-calorie-counter-main`.

## 3. Start it

In the terminal, type `cd ` (with a space after it), drag the `simple-calorie-counter-main` folder into the window and press Enter. Then run:

```bash
pnpm install
pnpm --filter @scc/mobile start
```

The terminal shows a QR code.

## 4. Open it on your phone

*Android is the tested route. On an iPhone this goes through Expo Go too, but it has not been tried on one yet, and Expo Go supports only some phone features, so the camera or barcode scanner may not work.*

1. Install **Expo Go** from the App Store (iPhone) or Google Play (Android).
2. Make sure the phone is on the same Wi-Fi as the computer.
3. Android: open Expo Go and scan the QR code. iPhone: scan it with the Camera app and tap the link that appears.

## 5. Add your key

Lagom estimates a meal by sending your photo or description to an AI model, using a key of your own. In the app, open **Settings** and paste the key. How to get one is below.

## Getting an OpenRouter key

The app uses AI models (to recognise what is on your plate and how much of it there is). It does not include one: you bring your own access, so you pay only for what you use and nobody sits between you and the model.

**What OpenRouter is.** [OpenRouter](https://openrouter.ai) is a service that gives access to many AI models, from Google, Anthropic, OpenAI and others, through one account and one key. Many apps that let you choose your own model use it. We have no connection to it: this project is not affiliated with, sponsored by or paid by OpenRouter. We suggest it because it is a standard tool for this and, as far as we know, usually the cheapest way to pay for exactly the AI you use, with no subscription. Check its current prices yourself at [openrouter.ai](https://openrouter.ai).

1. Go to [openrouter.ai](https://openrouter.ai) and choose **Sign in**. Create an account with your email, or with Google or GitHub.
2. Add credit: open your account menu, choose **Credits**, and add a small amount, such as $5. That lasts a long time (in the maker's tests a meal costs well under a cent). It is prepaid, so you cannot be charged more than you add.
3. Create the key: go to [openrouter.ai/keys](https://openrouter.ai/keys), choose **Create key**, give it a name such as "Lagom", and if you like set a credit limit on it. Copy the key when it is shown; it is shown only once. (Menu names may differ a little as the site changes.)
4. Paste it into the app: in Lagom open **Settings** and paste it into the API key field
5. Keep the key private, like a password. If it leaks, delete it on the same page and make a new one.

Your meals, weight and key stay on your phone. Photos are used for the estimate and are not kept.

## If something goes wrong

- *"command not found"*: close the terminal, open a new one, and try again.
- The phone cannot find the app: check that both are on the same Wi-Fi, and that a firewall is not blocking it.
- Estimates fail: check that the key is pasted without spaces and that your OpenRouter account has credit.

If you are stuck, [open an issue](https://github.com/rasmusgiotasandersson/simple-calorie-counter/issues) and say which step.
