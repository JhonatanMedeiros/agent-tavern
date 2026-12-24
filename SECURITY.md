# Security

## Reporting

Please do not open a public issue for a security problem. Use **Security → Report a vulnerability**
on the GitHub repository (private vulnerability reporting).

Include what you did, what happened and the plugin and Orca versions. Leave out tokens, private code
and task titles you would not want shared.

Only the latest version is supported.

## What matters here

The worker runs with full access, as Orca describes any plugin worker. Of particular interest:

- anything that makes it use the network, processes or files;
- tool input or output being stored or shown;
- the tool hooks refusing or delaying an agent's work;
- text from a task or workspace being interpreted as markup or code in a screen.
