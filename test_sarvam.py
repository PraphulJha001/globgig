import os
from dotenv import load_dotenv
from sarvamai import SarvamAI

load_dotenv()
client = SarvamAI(api_subscription_key=os.getenv("SARVAM_API_KEY"))

response = client.chat.completions(
    model="sarvam-105b",
    messages=[{"role": "user", "content": "Say hello in Kannada and Hindi."}],
)
print(response.choices[0].message.content)