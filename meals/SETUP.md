# Family Meals: setup

The app is a static page on GitHub Pages. The family's data (recipes, plan,
ratings, ideas, shopping list) lives in a free Supabase project. Only people
with an account can read or change it.

You can try the app without any setup at <https://raemone.github.io/meals/?demo>.
The demo keeps its data in the browser and lets you switch between a pretend
family of two parents and two kids.

## How it stays private

- **No public sign-up.** A database trigger refuses any new account unless a
  parent has just added that person from the Family tab. The `family` edge
  function is the only place that creates accounts.
- **Nothing for anonymous visitors.** The `anon` role has no access to any
  table. Row level security also checks that the signed-in user is a family
  member, so an account that isn't in the family sees nothing.
- **Kids have limited access.** Kids sign in with their first name and a
  password a parent sets. They can suggest dishes, vote and rate meals, and
  change their own emoji. They can't change the plan, recipes, shopping list
  or family.
- **No email reset for kid passwords.** A kid's account email is
  `name@kids.meals.invalid`, and `.invalid` can never receive mail. Only a
  parent can reset a kid's password, from the Family tab.
- **The keys in `js/config.js` are not secrets.** The URL and publishable key
  are meant to be in the page. They grant nothing without a family member's
  sign-in.

## 1. Create the Supabase project

1. In the [Supabase dashboard](https://supabase.com/dashboard), create an
   organization called **Home** on the Free plan.
2. Ask Claude to finish the setup. Claude will:
   - create the `family-meals` project in Paris (eu-west-3);
   - apply the two files in `supabase/migrations/`, in order;
   - deploy `supabase/functions/family` with *Verify JWT* off (the function
     checks the caller itself);
   - put the project URL and publishable key in `js/config.js`.

   To do it by hand instead:
   - Run the files in `supabase/migrations/` in the SQL editor, in order.
   - Deploy the function with `supabase functions deploy family --no-verify-jwt`.
   - Copy *Project URL* and the *Publishable key* into `js/config.js`.
   - In `index.html`, narrow `connect-src` to your project's host.

## 2. Settings only you should enter

1. **Setup code.** Go to *Edge Functions → Secrets* and add
   `FAMILY_SETUP_CODE` with a long phrase only you know. It's needed once, to
   create the first parent. Don't paste it into a chat.
2. **Turn off sign-ups.** Go to *Authentication → Sign In / Providers* and
   turn off **Allow new users to sign up**. The trigger already blocks
   strangers, and this adds a second lock. Parents can still add people from
   the app.

## 3. First sign-in

1. Open <https://raemone.github.io/meals/> and tap
   **First time here? Set up the family**.
2. Enter the setup code, your first name, your email and a password of at
   least 8 characters. This only works while the family is empty.
3. Once you're in, the 47 starter recipes load. You can delete the
   `FAMILY_SETUP_CODE` secret now.

## 4. Add the family

Open the **Family** tab and tap **Add someone**. The app suggests a fun
password, which you can keep or change.

- **Parent:** enter their name and email. They sign in on the *Grown-up*
  side and can change their password afterwards.
- **Kid:** enter their first name. They sign in on the *Kid* side with their
  first name and the password, so write it down for them.

The Family tab is also where you set how many people you usually cook for
(4 to start with). Recipes and the shopping list scale to it.

Use **Password** on anyone's row to set a new password. If both parents are
locked out, reset a password in the Supabase dashboard under
*Authentication → Users*.

## 5. Put it on the iPhone and iPad

In Safari, open <https://raemone.github.io/meals/>, tap **Share**, then
**Add to Home Screen**. The app opens full screen and stays signed in.

## Good to know

- **Free projects pause after about a week with no activity.** Using the app
  weekly normally keeps it awake. If it pauses, open the project in the
  dashboard and click **Restore**; no data is lost.
- **Backups.** The Family tab has *Download backup* and *Restore from file*
  (a JSON file). The demo uses the same format.
